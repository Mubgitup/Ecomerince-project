import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import '../component/header.css';
import './HomePages.css';
import { Header } from '../component/header';
import { getProducts } from '../api.js';
import { useCart } from '../context/CartContext';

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
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [productsError, setProductsError] = useState('');
  const [searchTerm, setSearchTerm] = useState(initialQuery);
  const [selectedQuantities, setSelectedQuantities] = useState({});
  const [addedIds, setAddedIds] = useState(new Set());
  const [addingIds, setAddingIds] = useState(new Set());
  const [cartNotice, setCartNotice] = useState('');
  const addedTimers = useRef({});
  const { addToCart } = useCart();

  useEffect(() => {
    const paramSearch = searchParams.get('search') || '';
    setSearchTerm(paramSearch);
  }, [searchParams]);

  useEffect(() => {
    let ignore = false;

    async function loadProducts() {
      setLoading(true);
      try {
        const data = await getProducts(searchTerm);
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
  }, [searchTerm]);

  function handleSearch(term) {
    setSearchTerm(term);
    if (term) {
      setSearchParams({ search: term });
    } else {
      setSearchParams({});
    }
  }

  function handleClearSearch() {
    setSearchTerm('');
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

  const isFiltered = searchTerm.trim().length > 0;

  return (
    <>
      <title>Ecommerce Project</title>
      <Header
        onSearch={handleSearch}
        searchTerm={searchTerm}
      />
      <div className="home-page">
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
                <p>No products found for &ldquo;{searchTerm}&rdquo;.</p>
                <button className="clear-search-button" type="button" onClick={handleClearSearch}>
                  Clear search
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
            const threshold = product.lowStockThreshold ?? 10;
            const isOutOfStock = stock <= 0;
            const isLowStock = stock > 0 && stock <= threshold;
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

                <div className="product-price">{formatPrice(product.priceCents)}</div>

                {isOutOfStock && (
                  <div className="product-stock-note product-stock-out">Out of stock</div>
                )}
                {isLowStock && (
                  <div className="product-stock-note product-stock-low">Only {stock} left</div>
                )}

                <div className="product-quantity-container">
                  <select
                    value={selectedQuantities[product.id] || 1}
                    onChange={(event) => handleQuantityChange(product.id, event)}
                    disabled={isOutOfStock}
                    aria-label={`Quantity for ${product.name}`}
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="product-spacer"></div>

                <div className="added-to-cart" style={{ opacity: addedIds.has(product.id) ? 1 : 0 }}>
                  <img src="/images/icons/checkmark.png" alt="Added" />
                  Added
                </div>

                <button
                  className="add-to-cart-button button-primary"
                  type="button"
                  disabled={isOutOfStock || addingIds.has(product.id)}
                  onClick={() => handleAddToCart(product.id)}
                >
                  {isOutOfStock ? 'Out of Stock' : addingIds.has(product.id) ? 'Adding...' : 'Add to Cart'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
