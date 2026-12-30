'use server';

import { db } from '@/lib/db';
import { settings, paymentMethods } from '@/drizzle/schema';
import { asc, eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { requirePermission } from '@/lib/auth';
import { isMercadoPagoConfigured } from '@/lib/mercadopago';
import { DEFAULT_TRACKING_MESSAGE } from '@/lib/checkout-messages';
import { getDefaultSiteUrl, normalizeSiteUrl } from '@/lib/site-url';
import { normalizeAnalyticsId, normalizeSiteVerification } from '@/lib/analytics';
import { getAliasError, getCbuError, normalizeCbu } from '@/lib/bank-transfer';
import { parseOrderExpiryDays } from '@/lib/orders/expiry';
import { getPaymentLogo } from '@/lib/payment-logos';
import { SOCIAL_NETWORKS, normalizeSocialUrl } from '@/lib/social';
import {
  DEFAULT_HOME_CAROUSEL_SLIDES,
  normalizeHomeCarouselSlides,
  type HomeCarouselSlide,
} from '@/lib/home-carousel';

export interface StoreSettings {
  // Contact info
  storeName: string;
  storeEmail: string;
  storePhone: string;
  storeAddress: string;
  showPhoneInHeader: boolean;
  showSocialInFooter: boolean;
  instagramUrl: string;
  facebookUrl: string;
  tiktokUrl: string;
  youtubeUrl: string;
  twitterUrl: string;
  pinterestUrl: string;
  // Payment
  paymentMpEnabled: boolean;
  paymentWhatsappEnabled: boolean;
  whatsappFloatingEnabled: boolean;
  whatsappCheckoutEnabled: boolean;
  whatsappOrderMode: 'quick' | 'formal' | 'both';
  whatsappButtonText: string;
  whatsappNumber: string;
  whatsappMessageTemplate: string;
  footerCopyrightText: string;
  footerConsumerEnabled: boolean;
  footerConsumerText: string;
  footerConsumerUrl: string;
  footerMadeInEnabled: boolean;
  footerMadeWithText: string;
  footerMadeInText: string;
  imageConversionToWebp: boolean;
  publicSiteUrl: string;
  socialShareText: string;
  socialShareImageUrl: string;
  promoBarEnabled: boolean;
  promoBarText: string;
  promoBarLink: string;
  // Checkout options
  checkoutRequirePhone: boolean;
  checkoutNoteEnabled: boolean;
  checkoutNoteLabel: string;
  checkoutNoteRequired: boolean;
  checkoutTrackingMessage: string;
  /** Days an unpaid order keeps its stock. Zero means it is never cancelled. */
  orderExpiryDays: number;
  /** Emails about orders: to the customer, and to `storeEmail`. */
  orderEmailsCustomer: boolean;
  orderEmailsMerchant: boolean;
  // Legal pages. Empty texts show the ones in src/lib/legal.ts.
  legalName: string;
  legalTaxId: string;
  legalTermsText: string;
  legalPrivacyText: string;
  // Google. The verification code and the texts are for the home page.
  googleAnalyticsId: string;
  googleSiteVerification: string;
  homeSeoTitle: string;
  homeSeoDescription: string;
  // Bank transfer. Only shown to the buyer of a transfer order.
  bankTransferHolder: string;
  bankTransferAlias: string;
  bankTransferCbu: string;
}

export async function getSettings(): Promise<StoreSettings> {
  const rows = await db.select().from(settings);
  const map = Object.fromEntries(rows.map(r => [r.key, r.value]));
  return {
    // Contact info
    storeName: map['store_name'] || '',
    storeEmail: map['store_email'] || '',
    storePhone: map['store_phone'] || '',
    storeAddress: map['store_address'] || '',
    showPhoneInHeader: map['show_phone_in_header'] === 'true',
    showSocialInFooter: map['show_social_in_footer'] !== 'false',
    instagramUrl: map['instagram_url'] || '',
    facebookUrl: map['facebook_url'] || '',
    tiktokUrl: map['tiktok_url'] || '',
    youtubeUrl: map['youtube_url'] || '',
    twitterUrl: map['twitter_url'] || '',
    pinterestUrl: map['pinterest_url'] || '',
    // Payment
    paymentMpEnabled: map['payment_mp_enabled'] !== 'false',
    paymentWhatsappEnabled: map['payment_whatsapp_enabled'] !== 'false',
    whatsappFloatingEnabled: map['whatsapp_floating_enabled'] === 'true',
    whatsappCheckoutEnabled: map['whatsapp_checkout_enabled'] !== 'false',
    whatsappOrderMode: (map['whatsapp_order_mode'] === 'formal' || map['whatsapp_order_mode'] === 'both' ? map['whatsapp_order_mode'] : 'quick') as 'quick' | 'formal' | 'both',
    whatsappButtonText: map['whatsapp_button_text'] || 'Consultar por WhatsApp',
    whatsappNumber: map['whatsapp_number'] || '',
    whatsappMessageTemplate: map['whatsapp_message_template'] || '¡Hola! Quiero consultar sobre mi pedido:',
    footerCopyrightText: map['footer_copyright_text'] || 'Copyright Tendencia Shop - 20323692352 - 2026.',
    footerConsumerEnabled: map['footer_consumer_enabled'] !== 'false',
    footerConsumerText: map['footer_consumer_text'] || 'Defensa del consumidor',
    footerConsumerUrl: map['footer_consumer_url'] || 'https://www.argentina.gob.ar/produccion/defensadelconsumidor/formulario',
    footerMadeInEnabled: map['footer_made_in_enabled'] !== 'false',
    footerMadeWithText: map['footer_made_with_text'] || 'Hecho con',
    footerMadeInText: map['footer_made_in_text'] || 'en Tucumán',
    imageConversionToWebp: map['image_conversion_to_webp'] === 'true',
    publicSiteUrl: normalizeSiteUrl(map['public_site_url'] || '') || getDefaultSiteUrl(),
    socialShareText: map['social_share_text'] || 'Mirá este producto: {product}',
    socialShareImageUrl: map['social_share_image_url'] || '',
    promoBarEnabled: map['promo_bar_enabled'] !== 'false',
    promoBarText: map['promo_bar_text'] || 'Descuentos exclusivos para comprar al por mayor - ¡contactanos!',
    promoBarLink: map['promo_bar_link'] || '',
    // Checkout options
    checkoutRequirePhone: map['checkout_require_phone'] === 'true',
    checkoutNoteEnabled: map['checkout_note_enabled'] !== 'false',
    checkoutNoteLabel: map['checkout_note_label'] || 'Notas del pedido',
    checkoutNoteRequired: map['checkout_note_required'] === 'true',
    checkoutTrackingMessage: map['checkout_tracking_message'] || DEFAULT_TRACKING_MESSAGE,
    orderExpiryDays: parseOrderExpiryDays(map['order_expiry_days']),
    orderEmailsCustomer: map['order_emails_customer'] !== 'false',
    orderEmailsMerchant: map['order_emails_merchant'] !== 'false',
    legalName: map['legal_name'] || '',
    legalTaxId: map['legal_tax_id'] || '',
    legalTermsText: map['legal_terms_text'] || '',
    legalPrivacyText: map['legal_privacy_text'] || '',
    googleAnalyticsId: map['google_analytics_id'] || '',
    googleSiteVerification: map['google_site_verification'] || '',
    homeSeoTitle: map['home_seo_title'] || 'Tendencia Shop - Tu estilo capibara, nuestra tendencia',
    homeSeoDescription: map['home_seo_description'] || 'Descubrí nuestra colección de productos capibara. Envíos a todo el país.',
    bankTransferHolder: map['bank_transfer_holder'] || '',
    bankTransferAlias: map['bank_transfer_alias'] || '',
    bankTransferCbu: map['bank_transfer_cbu'] || '',
  };
}

export async function saveSettings(data: Partial<StoreSettings>): Promise<void> {
  // C4-TRACE: configuration mutations are restricted to authenticated admins.
  await requirePermission('settings');
  const values: Partial<StoreSettings> = { ...data };
  for (const { id, key } of SOCIAL_NETWORKS) {
    const value = values[key];
    if (value === undefined) continue;
    const { url, error } = normalizeSocialUrl(id, value);
    if (error) throw new Error(error);
    values[key] = url;
  }
  if (values.orderExpiryDays !== undefined) values.orderExpiryDays = parseOrderExpiryDays(values.orderExpiryDays);
  if (values.googleAnalyticsId !== undefined) {
    const { value, error } = normalizeAnalyticsId(values.googleAnalyticsId);
    if (error) throw new Error(error);
    values.googleAnalyticsId = value;
  }
  if (values.googleSiteVerification !== undefined) {
    const { value, error } = normalizeSiteVerification(values.googleSiteVerification);
    if (error) throw new Error(error);
    values.googleSiteVerification = value;
  }
  if (values.bankTransferAlias !== undefined) values.bankTransferAlias = values.bankTransferAlias.trim();
  if (values.bankTransferCbu !== undefined) values.bankTransferCbu = normalizeCbu(values.bankTransferCbu);
  const bankError = getAliasError(values.bankTransferAlias ?? '') ?? getCbuError(values.bankTransferCbu ?? '');
  if (bankError) throw new Error(bankError);
  const entries = Object.entries(values).filter(([, v]) => v !== undefined);
  for (const [rawKey, value] of entries) {
    const dbKey = rawKey.replace(/([A-Z])/g, '_$1').toLowerCase();

    await db
      .insert(settings)
      .values({ key: dbKey, value: String(value) })
      .onConflictDoUpdate({ target: settings.key, set: { value: String(value) } });
  }
  // Every store page shows some setting, and some of those pages are prerendered.
  revalidatePath('/', 'layout');
}

// ─── Home Banner ───

const BANNER_KEYS = {
  DESKTOP: 'home_banner_desktop',
  MOBILE:  'home_banner_mobile',
  LINK:    'home_banner_link',
  ALT:     'home_banner_alt',
  ACTIVE:  'home_banner_active',
};

export type HomeBannerData = {
  desktopUrl: string;
  mobileUrl: string;
  link: string;
  alt: string;
  isActive: boolean;
};

export async function getHomeBanner(): Promise<HomeBannerData> {
  const rows = await db.select().from(settings);
  const map = Object.fromEntries(rows.map(r => [r.key, r.value]));
  return {
    desktopUrl: map[BANNER_KEYS.DESKTOP] || '',
    mobileUrl:  map[BANNER_KEYS.MOBILE]  || '',
    link:       map[BANNER_KEYS.LINK]     || '',
    alt:        map[BANNER_KEYS.ALT]      || '',
    isActive:   map[BANNER_KEYS.ACTIVE] === 'true',
  };
}

export async function saveHomeBanner(data: HomeBannerData): Promise<void> {
  // C4-TRACE: only admins may publish the homepage banner.
  await requirePermission('settings');
  const entries = [
    [BANNER_KEYS.DESKTOP, data.desktopUrl],
    [BANNER_KEYS.MOBILE,  data.mobileUrl],
    [BANNER_KEYS.LINK,    data.link],
    [BANNER_KEYS.ALT,     data.alt],
    [BANNER_KEYS.ACTIVE,  String(data.isActive)],
  ] as const;
  for (const [key, value] of entries) {
    await db
      .insert(settings)
      .values({ key, value })
      .onConflictDoUpdate({ target: settings.key, set: { value } });
  }
  revalidatePath('/');
}

// C4-TRACE: persist ordered carousel slides as a single settings value without a schema migration.
const HOME_CAROUSEL_SLIDES_KEY = 'home_carousel_slides';

export async function getHomeCarouselSlides(): Promise<HomeCarouselSlide[]> {
  const [row] = await db
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, HOME_CAROUSEL_SLIDES_KEY))
    .limit(1);

  if (!row) return DEFAULT_HOME_CAROUSEL_SLIDES;

  try {
    const parsed: unknown = JSON.parse(row.value);
    return normalizeHomeCarouselSlides(parsed);
  } catch {
    return DEFAULT_HOME_CAROUSEL_SLIDES;
  }
}

export async function saveHomeCarouselSlides(slides: HomeCarouselSlide[]): Promise<void> {
  await requirePermission('settings');
  // C4-TRACE: validate the admin payload before persisting carousel configuration.
  const normalizedSlides = normalizeHomeCarouselSlides(slides);

  await db
    .insert(settings)
    .values({ key: HOME_CAROUSEL_SLIDES_KEY, value: JSON.stringify(normalizedSlides) })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value: JSON.stringify(normalizedSlides) },
    });
  revalidatePath('/');
}

// ─── Payment Methods ───

export type PaymentMethodRow = typeof paymentMethods.$inferSelect;

/** Whether the server has the Mercado Pago keys, so the page can warn that the method is still hidden. */
export async function getMercadoPagoReady(): Promise<boolean> {
  await requirePermission('settings');
  return isMercadoPagoConfigured();
}

export async function getPaymentMethods(): Promise<PaymentMethodRow[]> {
  try {
    const rows = await db
      .select()
      .from(paymentMethods)
      .orderBy(asc(paymentMethods.position));
    return rows.map((row) => ({ ...row, logoUrl: getPaymentLogo(row.id, row.logoUrl) }));
  } catch {
    return [];
  }
}

export async function savePaymentMethods(
  methods: Array<{ id: string; name: string; type: string; isActive: boolean; discountPercent: number | null; position: number; logoUrl: string | null }>
): Promise<void> {
  // C4-TRACE: payment-method settings mutations require admin authorization.
  await requirePermission('settings');
  for (const method of methods) {
    if (method.discountPercent != null && (!Number.isInteger(method.discountPercent) || method.discountPercent < 0 || method.discountPercent > 100)) {
      throw new Error(`El descuento de ${method.name} debe ser un porcentaje entero entre 0 y 100.`);
    }
    await db
      .insert(paymentMethods)
      .values({
        id: method.id,
        name: method.name,
        type: method.type,
        isActive: method.isActive,
        discountPercent: method.discountPercent,
        logoUrl: method.logoUrl,
        position: method.position,
      })
      .onConflictDoUpdate({
        target: paymentMethods.id,
        set: {
          isActive: method.isActive,
          discountPercent: method.discountPercent,
          position: method.position,
        },
      });
  }
  // The store pages announce the methods and the transfer price.
  revalidatePath('/', 'layout');
}
