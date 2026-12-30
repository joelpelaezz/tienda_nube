/** Google Analytics 4: rules shared by the settings page, the server and the store. Nothing is sent without the visitor's consent. */
type Normalized = { value: string; error?: string };

const ANALYTICS_ID = /(?<![A-Z0-9-])G-[A-Z0-9]{4,20}(?![A-Z0-9-])/i;

/** Accepts the measurement ID or the whole code that Google gives to paste. */
export function normalizeAnalyticsId(text: string): Normalized {
  if (!text.trim()) return { value: '' };
  const id = text.match(ANALYTICS_ID)?.[0].toUpperCase();
  return id ? { value: id } : { value: '', error: 'El ID de medición empieza con G-, por ejemplo G-ABC123DEF4.' };
}

/** Accepts the code, the HTML tag or the DNS text of Search Console. */
export function normalizeSiteVerification(text: string): Normalized {
  const clean = text.trim();
  if (!clean) return { value: '' };
  const code = clean.match(/content=["']([^"']+)["']/)?.[1] ?? clean.replace(/^google-site-verification=/, '');
  return /^[\w-]{20,100}$/.test(code)
    ? { value: code }
    : { value: '', error: 'Pegá la etiqueta HTML completa que te da Search Console.' };
}

/** The back office is not the store, and the address of the password pages must not leave it. */
export const isPrivatePath = (pathname: string): boolean => /^\/(admin|recuperar|restablecer)(\/|$)/.test(pathname);

export type AnalyticsItem = { item_id: string; item_name: string; item_variant?: string; price?: number; quantity: number };

export function toAnalyticsItem({ id, name, price, variant, quantity = 1 }: {
  id: number | string; name: string; /** Cents. */ price: number | null; variant?: string | null; quantity?: number;
}): AnalyticsItem {
  return {
    item_id: String(id),
    item_name: name,
    ...(variant ? { item_variant: variant } : {}),
    ...(price ? { price: price / 100 } : {}),
    quantity,
  };
}

export const getItemsValue = (items: AnalyticsItem[]): number =>
  Math.round(items.reduce((sum, { price = 0, quantity }) => sum + price * quantity, 0) * 100) / 100;

type Params = Record<string, unknown>;
type AnalyticsWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void } & Record<`ga-disable-${string}`, boolean>;

const CHOICE_KEY = 'cookies-choice';
const CHOICE_EVENT = 'cookies-choice-change';
export type CookieChoice = 'all' | 'necessary';

export function getCookieChoice(): CookieChoice | null {
  const choice = localStorage.getItem(CHOICE_KEY);
  return choice === 'all' || choice === 'necessary' ? choice : null;
}

/** `null` asks the visitor again. */
export function setCookieChoice(choice: CookieChoice | null): void {
  if (choice) localStorage.setItem(CHOICE_KEY, choice);
  else localStorage.removeItem(CHOICE_KEY);
  if (choice === 'necessary') pending.length = 0;
  window.dispatchEvent(new Event(CHOICE_EVENT));
}

export function subscribeToCookieChoice(onChange: () => void): () => void {
  window.addEventListener(CHOICE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHOICE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** What happened before the visitor answered. It stays in this page and is dropped if they say no. */
const pending: [string, Params][] = [];
let startedId = '';

/** Measuring must never stop a purchase: any problem here is ignored. */
export function trackEvent(name: string, params: Params): void {
  try {
    if (isPrivatePath(window.location.pathname)) return;
    const target = window as unknown as AnalyticsWindow;
    if (startedId && target.gtag) target.gtag('event', name, params);
    else if (pending.length < 20 && getCookieChoice() !== 'necessary') pending.push([name, params]);
  } catch {
    // Nothing to do: the event is lost.
  }
}

export function trackItems(name: 'view_item' | 'add_to_cart' | 'begin_checkout', items: AnalyticsItem[]): void {
  trackEvent(name, { currency: 'ARS', value: getItemsValue(items), items });
}

export function trackPurchase(order: { orderNumber: string; /** Cents. */ total: number; paymentMethod: string; items: AnalyticsItem[] }): void {
  trackEvent('purchase', {
    transaction_id: order.orderNumber,
    currency: 'ARS',
    value: order.total / 100,
    payment_type: order.paymentMethod,
    items: order.items,
  });
}

export function startAnalytics(id: string): void {
  const target = window as unknown as AnalyticsWindow;
  target[`ga-disable-${id}`] = false;
  if (startedId) return;
  startedId = id;
  const dataLayer = (target.dataLayer ??= []);
  // Google's script only understands the `arguments` object, not an array.
  target.gtag = function gtag() {
    dataLayer.push(arguments);
  };
  target.gtag('js', new Date());
  target.gtag('config', id, { allow_google_signals: false, allow_ad_personalization_signals: false });
  for (const [name, params] of pending.splice(0)) target.gtag('event', name, params);
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
  document.head.append(script);
}

export function stopAnalytics(id: string, { forget = false } = {}): void {
  if (!id) return;
  (window as unknown as AnalyticsWindow)[`ga-disable-${id}`] = true;
  if (!forget) return;
  const domains = window.location.hostname.split('.').map((_, index, parts) => parts.slice(index).join('.'));
  for (const cookie of document.cookie.split('; ')) {
    const name = cookie.split('=')[0];
    if (!/^_ga(_|$)/.test(name)) continue;
    document.cookie = `${name}=; Max-Age=0; Path=/`;
    for (const domain of domains) document.cookie = `${name}=; Max-Age=0; Path=/; Domain=${domain}`;
  }
}
