import Header from '@/components/Header';
import Link from 'next/link';
import Footer from '@/components/Footer';
import ProductCard from '@/components/ProductCard';
import CartDrawer from '@/components/CartDrawer';
import HomeCarousel from '@/components/HomeCarousel';
import { STORE_LOGO_URL } from '@/lib/brand';
import { getActiveHomeCarouselSlides } from '@/lib/home-carousel';
import { getStoreJsonLd, serializeJsonLd } from '@/lib/seo';
import { SolidIcon } from '@/components/StoreIcon';
import { SocialIcon } from '@/components/social/SocialLinks';
import HomeBanner from '@/components/HomeBanner';
import { getSocialLinks } from '@/lib/social';
import SocialSection from '@/components/social/SocialSection';
import NewsletterForm from '@/components/NewsletterForm';
import { db } from '@/lib/db';
import { products, productImages, productVariants, productVariantOptions } from '@/drizzle/schema';
import { eq, desc, asc, isNotNull, inArray, and, or, sql } from 'drizzle-orm';
import type { ProductCardData } from '@/types/product';
import type { Metadata } from 'next';
import { getHomeBanner, getHomeCarouselSlides, getSettings } from '@/app/admin/configuracion/actions';
import { getStorePaymentMethods } from '@/lib/store-payments';
import { getVariantColorMetadata } from '@/lib/products/variant-color-metadata';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const [settings, slides] = await Promise.all([getSettings(), getHomeCarouselSlides()]);
  const { publicSiteUrl, homeSeoTitle: title, homeSeoDescription: description, storeName } = settings;
  const image = settings.socialShareImageUrl || getActiveHomeCarouselSlides(slides)[0]?.imageUrl;
  return {
    title,
    description,
    metadataBase: new URL(publicSiteUrl),
    alternates: { canonical: publicSiteUrl },
    ...(settings.googleSiteVerification ? { verification: { google: settings.googleSiteVerification } } : {}),
    openGraph: { title, description, url: publicSiteUrl, siteName: storeName, type: 'website', locale: 'es_AR', ...(image ? { images: [image] } : {}) },
    twitter: { card: 'summary_large_image' },
  };
}

async function getVariantCards(productIds: number[]) {
  if (productIds.length === 0) return [];
  const variants = await db.select({
    id: productVariants.id,
    productId: productVariants.productId,
    name: productVariants.name,
    price: productVariants.price,
    priceOffer: productVariants.priceOffer,
    stock: sql<number>`greatest(0, coalesce(${productVariants.stock}, 0) - coalesce(${productVariants.reservedStock}, 0))`,
  }).from(productVariants).where(and(inArray(productVariants.productId, productIds), eq(productVariants.isVisible, true)));
  const relations = variants.length > 0
    ? await db.select().from(productVariantOptions).where(inArray(productVariantOptions.productVariantId, variants.map((variant) => variant.id)))
    : [];
  const colorMetadata = await getVariantColorMetadata(variants.map((variant) => variant.id));
  return variants.map((variant) => ({
    ...variant,
    colorName: colorMetadata.get(variant.id)?.name ?? null,
    colorHex: colorMetadata.get(variant.id)?.colorHex ?? null,
    optionIds: relations.filter((relation) => relation.productVariantId === variant.id)
      .sort((a, b) => a.position - b.position)
      .map((relation) => String(relation.variantOptionId)),
  }));
}

async function getFeaturedProducts(): Promise<ProductCardData[]> {
  try {
    const items = await db
      .select({
        id: products.id,
        slug: products.slug,
        name: products.name,
        price: products.price,
        priceOffer: products.priceOffer,
        priceTransfer: products.priceTransfer,
        discount: products.discount,
        badge: products.badge,
        availableStock: sql<number>`greatest(0, coalesce(${products.stock}, 0) - coalesce(${products.reservedStock}, 0))`,
        productType: products.productType,
         imageUrl: sql<string | null>`(
           select pi.url from product_images pi
           where pi.product_id = ${products.id}
           order by pi.position asc nulls last, pi.id asc
           limit 1
         )`,
      })
      .from(products)
      .where(and(
        eq(products.isVisible, true),
        or(
          isNotNull(products.price),
          sql`exists (
            select 1 from product_variants pv
            where pv.product_id = ${products.id}
              and pv.is_visible = true
              and (coalesce(pv.stock, 0) - coalesce(pv.reserved_stock, 0)) > 0
              and coalesce(pv.price_offer, pv.price, ${products.price}) > 0
          )`,
        ),
      ))
      .orderBy(desc(products.createdAt))
      .limit(12);

    // Fetch variants for all products
    const productIds = items.map(p => p.id);
    const imageRows = productIds.length > 0
      ? await db.select({ productId: productImages.productId, url: productImages.url })
        .from(productImages)
        .where(inArray(productImages.productId, productIds))
        .orderBy(asc(productImages.position), asc(productImages.id))
      : [];
    const imageByProduct = new Map<number, string>();
    for (const image of imageRows) {
      if (!imageByProduct.has(image.productId)) imageByProduct.set(image.productId, image.url);
    }
    const allVariants = await getVariantCards(productIds);

    // Group variants by product
    const variantsByProduct = new Map<number, typeof allVariants>();
    for (const v of allVariants) {
      if (!variantsByProduct.has(v.productId)) {
        variantsByProduct.set(v.productId, []);
      }
      variantsByProduct.get(v.productId)!.push(v);
    }

    return items.map(p => ({
      ...p,
      imageUrl: imageByProduct.get(p.id) ?? null,
      variants: variantsByProduct.get(p.id) || [],
    }));
  } catch (error) {
    console.error('Error fetching featured products:', error);
    return [];
  }
}

async function getSaleProducts(): Promise<ProductCardData[]> {
  try {
    const items = await db
      .select({
        id: products.id,
        slug: products.slug,
        name: products.name,
        price: products.price,
        priceOffer: products.priceOffer,
        priceTransfer: products.priceTransfer,
        discount: products.discount,
        badge: products.badge,
        availableStock: sql<number>`greatest(0, coalesce(${products.stock}, 0) - coalesce(${products.reservedStock}, 0))`,
        productType: products.productType,
         imageUrl: sql<string | null>`(
           select pi.url from product_images pi
           where pi.product_id = ${products.id}
           order by pi.position asc nulls last, pi.id asc
           limit 1
         )`,
      })
      .from(products)
      .where(and(
        eq(products.isVisible, true),
        or(
          isNotNull(products.priceOffer),
          sql`exists (
            select 1 from product_variants pv
            where pv.product_id = ${products.id}
              and pv.is_visible = true
              and (coalesce(pv.stock, 0) - coalesce(pv.reserved_stock, 0)) > 0
              and pv.price_offer > 0
          )`,
        ),
      ))
      .orderBy(desc(products.createdAt))
      .limit(4);

    // Fetch variants for all products
    const productIds = items.map(p => p.id);
    const imageRows = productIds.length > 0
      ? await db.select({ productId: productImages.productId, url: productImages.url })
        .from(productImages)
        .where(inArray(productImages.productId, productIds))
        .orderBy(asc(productImages.position), asc(productImages.id))
      : [];
    const imageByProduct = new Map<number, string>();
    for (const image of imageRows) {
      if (!imageByProduct.has(image.productId)) imageByProduct.set(image.productId, image.url);
    }
    const allVariants = await getVariantCards(productIds);

    // Group variants by product
    const variantsByProduct = new Map<number, typeof allVariants>();
    for (const v of allVariants) {
      if (!variantsByProduct.has(v.productId)) {
        variantsByProduct.set(v.productId, []);
      }
      variantsByProduct.get(v.productId)!.push(v);
    }

    return items.map(p => ({
      ...p,
      imageUrl: imageByProduct.get(p.id) ?? null,
      variants: variantsByProduct.get(p.id) || [],
    }));
  } catch (error) {
    console.error('Error fetching sale products:', error);
    return [];
  }
}

export default async function HomePage() {
  // C4-TRACE: load editable homepage slides alongside the banner override and store contact settings.
  const [featuredProducts, saleProducts, homeBanner, homeCarouselSlides, storeSettings] = await Promise.all([
    getFeaturedProducts(),
    getSaleProducts(),
    getHomeBanner(),
    getHomeCarouselSlides(),
    getSettings(),
  ]);
  const storeName = storeSettings.storeName || 'Nuestra tienda';
  const facebook = getSocialLinks(storeSettings).find((link) => link.id === 'facebook');
  const paymentMethods = await getStorePaymentMethods(storeSettings);
  const showTransferPayment = paymentMethods.some((method) => method.id === 'transferencia');

  const jsonLd = getStoreJsonLd({
    name: storeName,
    siteUrl: storeSettings.publicSiteUrl,
    logo: STORE_LOGO_URL,
    email: storeSettings.storeEmail,
    phone: storeSettings.storePhone,
    address: storeSettings.storeAddress,
    profiles: getSocialLinks(storeSettings).map(({ url }) => url),
  });

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <Header />
      <CartDrawer />

      <main>
        {/* The banner is a picture, so the title is only for search engines and screen readers. */}
        <h1 className="sr-only">{storeSettings.homeSeoTitle}</h1>
        {/* Banner o Carousel */}
        {homeBanner.isActive && homeBanner.desktopUrl ? (
          <HomeBanner data={homeBanner} />
        ) : (
          <HomeCarousel slides={homeCarouselSlides} />
        )}

        {/* Trust badges */}
        <section className="home-trust">
          <div className="container">
            <div className="home-trust-grid">
              <div className="home-trust-item">
                <h3 className="home-trust-title"><SolidIcon name="truck" />Enviamos tu compra</h3>
                <p className="home-trust-text">Entregas a todo el país</p>
              </div>
              <div className="home-trust-item">
                <h3 className="home-trust-title"><SolidIcon name="payment" />Pagá como quieras</h3>
                <p className="home-trust-text">Tarjetas de crédito o efectivo</p>
              </div>
              <div className="home-trust-item">
                <h3 className="home-trust-title"><SolidIcon name="lock" />Comprá con seguridad</h3>
                <p className="home-trust-text">Tus datos siempre protegidos</p>
              </div>
            </div>
          </div>
        </section>

        {/* Destacados */}
        <section className="home-section">
          <div className="container">
            <h2 className="home-section-title">DESTACADOS</h2>
            <div className="products-grid products-grid--masonry">
              {featuredProducts.map((product) => (
                  <ProductCard key={`featured-${product.id}`} {...product} showTransferPayment={showTransferPayment} whatsappNumber={storeSettings.whatsappNumber} masonry />
              ))}
            </div>
            <div className="home-section-action">
              <Link href="/productos" className="home-btn-more">
                VER TODOS LOS PRODUCTOS
              </Link>
            </div>
          </div>
        </section>

        {/* Ofertas */}
        {saleProducts.length > 0 && (
          <section className="home-section home-section-alt">
            <div className="container">
              <h2 className="home-section-title">OFERTAS</h2>
              <div className="products-grid products-grid--masonry">
                {saleProducts.map((product) => (
                  <ProductCard key={`sale-${product.id}`} {...product} showTransferPayment={showTransferPayment} whatsappNumber={storeSettings.whatsappNumber} masonry />
                ))}
              </div>
            </div>
          </section>
        )}

        <div className="home-closing">
        {/* Newsletter + Facebook */}
        <section className="home-newsletter">
          <div className="container">
            <div className={`home-newsletter-grid ${facebook ? '' : 'home-newsletter-grid--single'}`}>
              <div className="home-newsletter-form">
                <h2 className="home-newsletter-title">NUESTRO NEWSLETTER</h2>
                <p className="home-newsletter-desc">
                  Inscribite para recibir nuestras últimas novedades.
                </p>
                <NewsletterForm />
              </div>
              {facebook && (
                <div className="home-newsletter-social">
                  <h2 className="home-newsletter-title">ESTAMOS EN FACEBOOK</h2>
                  <div className="home-facebook-card">
                    <div className="home-facebook-header">
                      <div className="home-facebook-avatar" aria-hidden="true">{storeName.charAt(0).toUpperCase()}</div>
                      <div>
                        <div className="home-facebook-name">{storeName}</div>
                        <a href={facebook.url} target="_blank" rel="noopener noreferrer" className="home-facebook-like">
                          <SolidIcon name="like" size={14} />Me gusta
                        </a>
                      </div>
                    </div>
                    <div className="home-facebook-footer">
                      <a href={facebook.url} target="_blank" rel="noopener noreferrer" className="home-facebook-link">
                        Visitá nuestra página <SocialIcon id="facebook" />
                      </a>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Seguinos */}
        <SocialSection className="home-follow" titleClassName="home-section-title container" />
        </div>
      </main>

      <Footer />
    </>
  );
}
