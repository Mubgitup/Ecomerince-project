import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import '../component/header.css';
import './HomePages.css';
import { Header } from '../component/header';
import { getCategories, getProducts } from '../api.js';
import { useCart } from '../context/CartContext';
import { useWebsiteContent } from '../context/WebsiteContentContext.jsx';
import { SiteFooter } from './WebsiteInfoPage.jsx';
import './WebsiteInfoPage.css';
import './StorefrontContent.css';

const IMAGE_FALLBACK =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><rect width="100%" height="100%" fill="#f0f0f0"/><text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" fill="#999" font-size="14" font-family="sans-serif">No image</text></svg>'
  );

function formatPrice(priceCents) {
  return `$${(priceCents / 100).toFixed(2)}`;
}

export function HomePages() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('search') || '';
  const initialCat = searchParams.get('category') || '';

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [productsError, setProductsError] = useState('');
  const [searchTerm, setSearchTerm] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState(initialCat);
  const [sortBy, setSortBy] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);

  const [selectedQuantities, setSelectedQuantities] = useState({});
  const [addedIds, setAddedIds] = useState(new Set());
  const [addingIds, setAddingIds] = useState(new Set());
  const [cartNotice, setCartNotice] = useState('');
  const addedTimers = useRef({});
  const { addToCart } = useCart();
  const website = useWebsiteContent();
  const homepage = website.homepage || {};

  useEffect(() => {
    getCategories().then((data) => setCategories(Array.isArray(data) ? data : [])).catch(() => {});
  }, []);

  useEffect(() => {
    setSearchTerm(searchParams.get('search') || '');
    setSelectedCategory(searchParams.get('category') || '');
  }, [searchParams]);

  useEffect(() => {
    let ignore = false;

    async function loadProducts() {
      setLoading(true);
      try {
        const data = await getProducts({
          search: searchTerm || undefined,
          category: selectedCategory || undefined,
          sort: sortBy || undefined,
          inStockOnly: inStockOnly ? 'true' : undefined
        });
        if (!ignore) {
          if (!Array.isArray(data)) {
            throw new Error('The products API returned an invalid response.');
          }
          setProducts(data);
          setProductsError('');
        }
      } catch (error) {
        console.error('Failed to load products:', error);
        if (!ignore) {
          setProductsError('Unable to load products. Make sure the backend is running, then refresh the page.');
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadProducts();
    return () => {
      ignore = true;
      Object.values(addedTimers.current).forEach(clearTimeout);
      addedTimers.current = {};
    };
  }, [searchTerm, selectedCategory, sortBy, inStockOnly]);

  function updateFilters(nextSearch, nextCat) {
    const params = {};
    if (nextSearch) params.search = nextSearch;
    if (nextCat) params.category = nextCat;
    setSearchParams(params);
  }

  function handleSearch(term) {
    setSearchTerm(term);
    updateFilters(term, selectedCategory);
  }

  function handleClearSearch() {
    setSearchTerm('');
    setSelectedCategory('');
    setInStockOnly(false);
    setSortBy('');
    setSearchParams({});
  }

  function handleQuantityChange(productId, event) {
    const quantity = Number(event.target.value);
    if (Number.isInteger(quantity) && quantity >= 1 && quantity <= 10) {
      setSelectedQuantities((prev) => ({ ...prev, [productId]: quantity }));
    }
  }

  async function handleAddToCart(productId) {
    if (addingIds.has(productId)) {
      return;
    }
    const quantity = selectedQuantities[productId] || 1;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
      setProductsError('Quantity must be between 1 and 10.');
      return;
    }

    setCartNotice('');
    setAddingIds((prev) => new Set(prev).add(productId));

    const result = await addToCart(productId, quantity);

    setAddingIds((prev) => {
      const next = new Set(prev);
      next.delete(productId);
      return next;
    });

    if (result?.ok) {
      setAddedIds((prev) => new Set(prev).add(productId));
      clearTimeout(addedTimers.current[productId]);
      addedTimers.current[productId] = setTimeout(() => {
        setAddedIds((prev) => {
          const next = new Set(prev);
          next.delete(productId);
          return next;
        });
        delete addedTimers.current[productId];
      }, 2000);
    } else if (result?.error) {
      setCartNotice(result.error);
    }
  }

  const isFiltered = searchTerm.trim().length > 0 || selectedCategory.length > 0 || inStockOnly;
  const fontStacks = {
    system: 'system-ui, sans-serif',
    arial: 'Arial, sans-serif',
    georgia: 'Georgia, serif',
    trebuchet: 'Trebuchet MS, sans-serif'
  };

  return (
    <div
      className={`storefront-page theme-${website.appearance?.theme || 'light'}`}
      style={{
        '--brand-primary': website.appearance?.primaryColor || '#00bfa6',
        '--brand-accent': website.appearance?.accentColor || '#243b53',
        fontFamily: fontStacks[website.appearance?.font] || fontStacks.system
      }}
    >
      <title>{website.brand?.businessName || 'Ecomerince Store'}</title>
      <Header
        onSearch={handleSearch}
        searchTerm={searchTerm}
      />
      {homepage.announcementEnabled && homepage.announcement && <div className="storefront-announcement" role="status">{homepage.announcement}</div>}
      {homepage.bannerEnabled && (
        <section className="storefront-hero" style={{ order: homepage.sectionOrder?.indexOf('banner') ?? 0, ...(homepage.bannerImage ? { backgroundImage: `linear-gradient(90deg, rgba(10, 35, 31, .88), rgba(10, 35, 31, .18)), url("${homepage.bannerImage}")` } : {}) }}>
          <div className="storefront-hero-copy">
            {homepage.bannerTitle && <h1>{homepage.bannerTitle}</h1>}
            {homepage.bannerText && <p>{homepage.bannerText}</p>}
            {homepage.primaryButtonLabel && <Link className="storefront-hero-button" to={homepage.primaryButtonHref || '/'}>{homepage.primaryButtonLabel}</Link>}
          </div>
        </section>
      )}
      <div className="home-page" style={{ order: homepage.sectionOrder?.indexOf('products') ?? 1 }}>
        <h1 className="storefront-products-title">{homepage.featuredTitle || 'Products'}</h1>
        <div className="store-filter-bar">
          <div className="store-category-pills">
            <button
              type="button"
              className={`store-cat-pill ${selectedCategory === '' ? 'active' : ''}`}
              onClick={() => { setSelectedCategory(''); updateFilters(searchTerm, ''); }}
            >
              All Products
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`store-cat-pill ${selectedCategory === cat.slug ? 'active' : ''}`}
                onClick={() => { setSelectedCategory(cat.slug); updateFilters(searchTerm, cat.slug); }}
              >
                {cat.name}
              </button>
            ))}
          </div>

          <div className="store-sort-controls">
            <label className="store-instock-toggle">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
              />
              <span>In Stock Only</span>
            </label>

            <select
              className="store-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort products"
            >
              <option value="">Sort: Featured</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating">Customer Rating</option>
              <option value="newest">Newest</option>
            </select>
          </div>
        </div>

        {productsError && (
          <p className="home-status-message" role="alert">
            {productsError}
          </p>
        )}

        {cartNotice && (
          <p className="home-status-message home-cart-notice" role="alert">
            {cartNotice}
          </p>
        )}

        {loading && <p className="home-status-message">Loading products...</p>}

        {!loading && !productsError && products.length === 0 && (
          <div className="home-status-message">
            {isFiltered ? (
              <>
                <p>No products matched your current search or filter.</p>
                <button className="clear-search-button" type="button" onClick={handleClearSearch}>
                  Reset filters
                </button>
              </>
            ) : (
              <p>No products are available right now. Please check back later.</p>
            )}
          </div>
        )}

        <div className="products-grid">
          {products.map((product) => {
            const stock = product.stockQuantity ?? 100;
            const hasVariants = Boolean(product.variants?.length);
            const threshold = product.lowStockThreshold ?? 10;
            const avail = product.availabilityStatus || 'In Stock';
            const isBlockedStatus = avail === 'Coming Soon' || avail === 'Discontinued';
            const isOutOfStock = stock <= 0 && !product.allowBackorder;
            const cannotBuy = isBlockedStatus || isOutOfStock;
            const isLowStock = !cannotBuy && stock > 0 && stock <= threshold;
            const hasDiscount =
              product.discountPriceCents !== null &&
              product.discountPriceCents !== undefined &&
              product.discountPriceCents < product.priceCents;

            const stars = product.rating?.stars ?? 4.5;
            const ratingCount = product.rating?.count ?? 0;

            return (
              <div key={product.id} className="product-container">
                <Link to={`/products/${product.id}`} className="product-image-container product-card-link">
                  <img
                    className="product-image"
                    src={`/${String(product.image || '').replace(/^\//, '')}`}
                    alt={product.name}
                    onError={(event) => {
                      event.currentTarget.onerror = null;
                      event.currentTarget.src = IMAGE_FALLBACK;
                    }}
                  />
                </Link>

                <Link to={`/products/${product.id}`} className="product-name limit-text-to-2-lines product-card-link">
                  {product.name}
                </Link>

                <div className="product-rating-container">
                  <img
                    className="product-rating-stars"
                    src={`/images/ratings/rating-${Math.round(stars) * 10}.png`}
                    alt={`${stars} stars`}
                  />
                  <div className="product-rating-count link-primary">{ratingCount}</div>
                </div>

                <div className="product-price">
                  {product.priceRangeCents ? (
                    <>{product.priceRangeCents.min !== product.priceRangeCents.max ? 'From ' : ''}{formatPrice(product.priceRangeCents.min)}</>
                  ) : hasDiscount ? (
                    <>
                      <span className="product-discount-price">{formatPrice(product.discountPriceCents)}</span>
                      <span className="product-original-price">{formatPrice(product.priceCents)}</span>
                    </>
                  ) : (
                    formatPrice(product.priceCents)
                  )}
                </div>

                {isBlockedStatus ? (
                  <div className="product-stock-note product-stock-low">{avail}</div>
                ) : isOutOfStock ? (
                  <div className="product-stock-note product-stock-out">Out of stock</div>
                ) : isLowStock ? (
                  <div className="product-stock-note product-stock-low">Only {stock} left</div>
                ) : null}

                {!hasVariants && <div className="product-quantity-container">
                  <select
                    value={selectedQuantities[product.id] || 1}
                    onChange={(event) => handleQuantityChange(product.id, event)}
                    disabled={cannotBuy}
                    aria-label={`Quantity for ${product.name}`}
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                </div>}

                <div className="product-spacer"></div>

                <div className="added-to-cart" style={{ opacity: addedIds.has(product.id) ? 1 : 0 }}>
                  <img src="/images/icons/checkmark.png" alt="Added" />
                  Added
                </div>

                {hasVariants ? (
                  <Link className="add-to-cart-button button-primary product-options-link" to={`/products/${product.id}`}>
                    {isOutOfStock ? 'View options · Out of stock' : 'Choose options'}
                  </Link>
                ) : (
                  <button
                    className="add-to-cart-button button-primary"
                    type="button"
                    disabled={cannotBuy || addingIds.has(product.id)}
                    onClick={() => handleAddToCart(product.id)}
                  >
                    {isBlockedStatus
                      ? avail
                      : isOutOfStock
                        ? 'Out of Stock'
                        : addingIds.has(product.id)
                          ? 'Adding...'
                          : 'Add to Cart'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <SiteFooter />
    </div>
  );
}
