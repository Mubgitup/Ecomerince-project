import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Header } from '../component/header.jsx';
import { getProduct, getErrorMessage } from '../api.js';
import { useCart } from '../context/CartContext.jsx';
import './HomePages.css';

function formatPrice(priceCents) {
  return `$${(priceCents / 100).toFixed(2)}`;
}

export function ProductDetailPage() {
  const { productId } = useParams();
  const { addToCart } = useCart();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const [cartFeedback, setCartFeedback] = useState('');

  useEffect(() => {
    let ignore = false;
    async function load() {
      setLoading(true);
      try {
        const data = await getProduct(productId);
        if (!ignore) {
          setProduct(data);
          setError('');
        }
      } catch (err) {
        if (!ignore) {
          setError(getErrorMessage(err, 'Product not found.'));
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, [productId]);

  async function handleAdd() {
    if (!product || adding || product.stockQuantity <= 0) return;
    setAdding(true);
    setCartFeedback('');
    const result = await addToCart(product.id, quantity);
    setAdding(false);
    if (result.ok) {
      setAdded(true);
      setTimeout(() => setAdded(false), 2000);
    } else {
      setCartFeedback(result.error || 'Could not add item to cart.');
    }
  }

  return (
    <>
      <title>{product ? `${product.name} | Ecommerce Project` : 'Product Details'}</title>
      <Header />
      <div className="home-page" style={{ maxWidth: '1000px', margin: '84px auto 60px', padding: '0 20px' }}>
        <div style={{ marginBottom: '18px' }}>
          <Link to="/" className="link-primary" style={{ textDecoration: 'none', fontWeight: 500 }}>
            &larr; Back to products
          </Link>
        </div>

        {loading && <p className="home-status-message">Loading product details...</p>}

        {error && (
          <p className="home-status-message" role="alert">
            {error}
          </p>
        )}

        {!loading && product && (
          <div className="product-detail-card">
            <div className="product-detail-image-box">
              <img
                src={`/${product.image.replace(/^\//, '')}`}
                alt={product.name}
                className="product-detail-image"
              />
            </div>

            <div className="product-detail-info">
              {product.category && (
                <span className="product-detail-category">{product.category.name}</span>
              )}
              <h1 className="product-detail-title">{product.name}</h1>

              <div className="product-rating-container">
                <img
                  className="product-rating-stars"
                  src={`/images/ratings/rating-${Math.round((product.rating?.stars || 4.5)) * 10}.png`}
                  alt={`${product.rating?.stars || 4.5} stars`}
                />
                <div className="product-rating-count link-primary">
                  {product.rating?.count ?? 0} reviews
                </div>
              </div>

              <div className="product-detail-price">{formatPrice(product.priceCents)}</div>

              <div className="product-detail-stock">
                {product.stockQuantity === 0 ? (
                  <span className="stock-pill stock-out">Out of Stock</span>
                ) : product.stockQuantity <= (product.lowStockThreshold || 10) ? (
                  <span className="stock-pill stock-low">Only {product.stockQuantity} left in stock</span>
                ) : (
                  <span className="stock-pill stock-in">In Stock ({product.stockQuantity} available)</span>
                )}
              </div>

              <p className="product-detail-description">
                {product.description || 'Quality everyday item ready for fast delivery.'}
              </p>

              {cartFeedback && (
                <p style={{ color: '#dc2626', fontSize: '14px', marginBottom: '10px' }} role="alert">
                  {cartFeedback}
                </p>
              )}

              <div className="product-detail-actions">
                <select
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  disabled={product.stockQuantity === 0}
                  aria-label="Select quantity"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
                    .filter((n) => n <= Math.max(1, product.stockQuantity))
                    .map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                </select>

                <button
                  type="button"
                  className="button-primary product-detail-add-btn"
                  disabled={adding || product.stockQuantity === 0}
                  onClick={handleAdd}
                >
                  {product.stockQuantity === 0 ? 'Out of Stock' : adding ? 'Adding...' : 'Add to Cart'}
                </button>
              </div>

              {added && (
                <div className="added-to-cart" style={{ opacity: 1, marginTop: '12px', color: '#198754' }}>
                  <img src="/images/icons/checkmark.png" alt="Added" />
                  Added to cart
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
