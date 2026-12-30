/** Legal pages. The merchant can replace these texts in Configuración → Páginas legales; an empty setting shows them. */
export type LegalStoreData = {
  storeName: string; storeEmail: string; storePhone: string; storeAddress: string;
  legalName: string; legalTaxId: string; orderExpiryDays: number;
  googleAnalyticsId?: string;
};

export type LegalBlock = { type: 'heading' | 'paragraph'; text: string } | { type: 'list'; items: string[] };

/** Plain text where "## " starts a heading and "- " a list item. */
export function parseLegalText(text: string): LegalBlock[] {
  const blocks: LegalBlock[] = [];
  let listOpen = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const last = blocks.at(-1);
    if (line.startsWith('- ')) {
      if (listOpen && last?.type === 'list') last.items.push(line.slice(2).trim());
      else blocks.push({ type: 'list', items: [line.slice(2).trim()] });
      listOpen = true;
      continue;
    }
    listOpen = false;
    if (line.startsWith('## ')) blocks.push({ type: 'heading', text: line.slice(3).trim() });
    else if (line) blocks.push({ type: 'paragraph', text: line });
  }
  return blocks;
}

const ANALYTICS_TEXT = 'Si lo aceptás, también usamos Google Analytics para saber cuánta gente visita la tienda, qué productos mira y qué compra. Usa cookies propias y Google recibe esos datos, que pueden guardarse fuera de la Argentina. No le enviamos tu nombre, tu email, tu teléfono ni tu dirección, y no los usamos para mostrarte publicidad. Podés cambiar tu respuesta cuando quieras desde esta página.';

const getStoreName = (store: LegalStoreData) => store.storeName || 'esta tienda';

function getOwner(store: LegalStoreData) {
  const owner = [store.legalName, store.legalTaxId && `CUIT ${store.legalTaxId}`].filter(Boolean).join(', ');
  const address = store.storeAddress && `con domicilio en ${store.storeAddress}`;
  return [owner, address].filter(Boolean).join(', ');
}

function getContact(store: LegalStoreData) {
  const channels = [store.storeEmail && `por email a ${store.storeEmail}`, store.storePhone && `por teléfono al ${store.storePhone}`].filter(Boolean);
  return [...channels, 'desde la página de contacto'].join(', ').replace(/, ([^,]*)$/, ' o $1');
}

export function getDefaultTerms(store: LegalStoreData): string {
  const name = getStoreName(store);
  const owner = getOwner(store);
  return `Estos términos se aplican a las compras que hacés en la tienda online de ${name}${owner ? ` (${owner})` : ''}. Al crear una cuenta o hacer un pedido, los aceptás.

## Tu cuenta
Para comprar necesitás una cuenta con datos verdaderos y actualizados. Cuidá tu contraseña y avisanos si creés que otra persona la está usando. Para comprar tenés que ser mayor de 18 años o contar con la autorización de quien te represente.

## Productos y precios
Los precios están en pesos argentinos. El precio que vale es el que ves al confirmar el pedido, antes de pagar. Algunos medios de pago pueden tener un precio distinto, que te mostramos antes de confirmar.
Las fotos son ilustrativas: puede haber pequeñas diferencias de color por la pantalla que uses.

## Pagos
Los medios de pago disponibles se muestran al finalizar la compra. Preparamos el pedido cuando recibimos el pago.${store.orderExpiryDays > 0 ? `
Reservamos los productos mientras esperamos el pago. Si no lo recibimos dentro de los ${store.orderExpiryDays} días, el pedido se cancela y los productos vuelven a estar a la venta.` : ''}

## Envíos
El costo y el plazo estimado se muestran antes de confirmar el pedido, según tu código postal y el medio que elijas. Revisá bien la dirección que nos das.

## Derecho de arrepentimiento
Podés arrepentirte de tu compra dentro de los 10 días corridos, contados desde que recibís el producto o desde que hacés la compra, lo que ocurra último. No tenés que dar un motivo ni pagar nada: los gastos de devolución corren por nuestra cuenta.
Para pedirlo, usá el Botón de arrepentimiento que está al pie de la tienda. Te damos un código para seguir tu solicitud.
El producto tiene que estar sin uso. Este derecho no se aplica en los casos que la ley exceptúa, como los productos perecederos o los hechos a tu medida.

## Garantía
Los productos nuevos tienen la garantía legal de 6 meses desde la entrega, y los usados, de 3 meses. Si tu producto llegó fallado o distinto de lo que compraste, escribinos y lo resolvemos.

## Consultas y reclamos
Podés comunicarte con nuestra atención al cliente ${getContact(store)}. También podés reclamar ante Defensa del Consumidor.

## Ley aplicable
Estos términos se rigen por las leyes de la República Argentina, incluida la Ley 24.240 de Defensa del Consumidor. Nada de lo que dicen limita los derechos que esa ley te da.`;
}

export function getDefaultPrivacy(store: LegalStoreData): string {
  const name = getStoreName(store);
  const owner = getOwner(store);
  return `Acá te contamos qué datos guarda ${name}${owner ? ` (${owner})` : ''}, para qué los usa y cómo podés pedir que los cambie o los borre.

## Qué datos guardamos
- Tu cuenta: nombre, email y contraseña. La contraseña se guarda cifrada y no podemos verla. Para frenar a quien intente adivinarla, contamos por un rato los intentos de ingreso, con tu email y tu conexión cifrados.
- Tus pedidos: productos, importes, nombre, email, teléfono, dirección de entrega, código postal, medio de pago y las notas que escribas.
- Tus mensajes: lo que nos escribís desde la página de contacto o el Botón de arrepentimiento.
- Tu suscripción a las novedades, si te anotaste.
- Datos técnicos básicos para evitar abusos y saber si se usan los botones de WhatsApp.

## Para qué los usamos
Para preparar y entregar tus pedidos, avisarte por email cómo avanzan, responderte, cumplir con obligaciones legales y, si te suscribiste, enviarte novedades. No vendemos tus datos.

## Con quién los compartimos
Solo con los servicios necesarios para que la tienda funcione: el alojamiento del sitio y su base de datos, el servicio que envía los emails de la tienda, Mercado Pago si pagás por ese medio y la empresa que entrega tu pedido. Algunos de esos servicios pueden guardar datos fuera de la Argentina.
Nunca vemos ni guardamos los datos de tu tarjeta: los cargás directamente en Mercado Pago.

## Cookies
Usamos las cookies necesarias para mantener tu sesión iniciada. El carrito se guarda en tu navegador. La página de contacto muestra un mapa de Google, que puede usar sus propias cookies.${store.googleAnalyticsId ? `
${ANALYTICS_TEXT}` : ''}

## Tus derechos
Podés pedir ver, corregir, actualizar o borrar tus datos ${getContact(store)}.
El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a los mismos en forma gratuita a intervalos no inferiores a seis meses, salvo que se acredite un interés legítimo al efecto conforme lo establecido en el artículo 14, inciso 3 de la Ley Nº 25.326.
La Agencia de Acceso a la Información Pública, en su carácter de Órgano de Control de la Ley Nº 25.326, tiene la atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas vigentes en materia de protección de datos personales.`;
}
