import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Header } from '../component/header.jsx';
import { createStockNotificationSubscription, getProduct, getRelatedProducts, getErrorMessage } from '../api.js';
import { useCart } from '../context/CartContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import './HomePages.css';

function formatPrice(priceCents) {
  return `$${(priceCents / 100).toFixed(2)}`;
}

export function ProductDetailPage() {
  const { productId } = useParams();
  const { addToCart } = useCart();
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [product, setProduct] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const [cartFeedback, setCartFeedback] = useState('');
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [notifying, setNotifying] = useState(false);
  const [notifyFeedback, setNotifyFeedback] = useState('');

  useEffect(() => {
    let ignore = false;
    async function load() {
      setLoading(true);
      try {
        const [data, relData] = await Promise.all([
          getProduct(productId),
          getRelatedProducts(productId).catch(() => [])
        ]);
        if (!ignore) {
          setProduct(data);
          setSelectedVariantId(data.variants?.length === 1 ? data.variants[0].id : '');
          setRelated(Array.isArray(relData) ? relData : []);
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

  const selectedVariant = product?.variants?.find((variant) => variant.id === selectedVariantId) || null;
  const requiresVariantSelection = Boolean(product?.variants?.length && !selectedVariant);
  const stock = selectedVariant ? selectedVariant.stockQuantity : product?.stockQuantity ?? 0;
  const priceCents = selectedVariant?.priceCents ?? product?.priceCents;
  const discountPriceCents = selectedVariant ? selectedVariant.discountPriceCents : product?.discountPriceCents;
  const avail = selectedVariant?.availabilityStatus || product?.availabilityStatus || 'In Stock';
  const canBackorder = selectedVariant ? false : product?.allowBackorder;
  const isBlocked = requiresVariantSelection || avail === 'Coming Soon' || avail === 'Discontinued' || avail === 'Unavailable' || (stock <= 0 && !canBackorder);
  const hasDiscount =
    product &&
    discountPriceCents !== null &&
    discountPriceCents !== undefined &&
    discountPriceCents < priceCents;

  async function handleAdd() {
    if (!product || adding || isBlocked) return;
    setAdding(true);
    setCartFeedback('');
    const result = await addToCart(product.id, quantity, selectedVariant?.id || null);
    setAdding(false);
    if (result.ok) {
      setAdded(true);
      setTimeout(() => setAdded(false), 2000);
    } else {
      setCartFeedback(result.error || 'Could not add item to cart.');
    }
  }

  async function handleNotifyMe() {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: `/products/${product.id}` } });
      return;
    }
    setNotifying(true);
    setNotifyFeedback('');
    try {
      await createStockNotificationSubscription(product.id, selectedVariant?.id || null);
      setNotifyFeedback('You will receive an in-app notification and an email when this item is back in stock. Email delivery depends on the store’s configured mail provider.');
    } catch (err) {
      setNotifyFeedback(getErrorMessage(err, 'Could not save your restock request.'));
    } finally {
      setNotifying(false);
    }
  }

  return (
    <>
      <title>{product ? `${product.name} | Ecommerce Project` : 'Product Details'}</title>
      <Header />
      <div className="home-page" style={{ maxWidth: '1040px', margin: '84px auto 60px', padding: '0 20px' }}>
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
          <>
            <div className="product-detail-card">
              <div className="product-detail-image-box">
                <img
                  src={`/${String(product.image || '').replace(/^\//, '')}`}
                  alt={product.name}
                  className="product-detail-image"
                />
              </div>

              <div className="product-detail-info">
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                  {product.category && (
                    <span className="product-detail-category">{product.category.name}</span>
                  )}
                  {product.brand && (
                    <span className="product-detail-category product-brand-pill">
                      Brand: {product.brand}
                    </span>
                  )}
                </div>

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

                {product.variants?.length > 0 && (
                  <div className="product-variant-selectors">
                    <label htmlFor="product-variant">Choose an option</label>
                    <select
                      id="product-variant"
                      value={selectedVariantId}
                      onChange={(event) => { setSelectedVariantId(event.target.value); setQuantity(1); setNotifyFeedback(''); }}
                    >
                      <option value="">Select a variation</option>
                      {product.variants.map((variant) => (
                        <option key={variant.id} value={variant.id}>
                          {variant.attributes?.map((attribute) => `${attribute.name}: ${typeof attribute.value === 'object' ? `${attribute.value.value} ${attribute.value.unit || ''}` : attribute.value}`).join(' · ') || variant.sku}
                          {' — '}{formatPrice(variant.discountPriceCents ?? variant.priceCents)}{variant.stockQuantity <= 0 ? ' · Out of stock' : ` · ${variant.stockQuantity} available`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {selectedVariant?.attributes?.length > 0 && (
                  <dl className="product-variant-attributes">
                    {selectedVariant.attributes.map((attribute) => (
                      <div key={attribute.attributeId}><dt>{attribute.name}</dt><dd>{typeof attribute.value === 'object' ? `${attribute.value.value} ${attribute.value.unit || ''}` : String(attribute.value)}</dd></div>
                    ))}
                  </dl>
                )}

                <div className="product-detail-price">
                  {hasDiscount ? (
                    <>
                      <span className="product-discount-price">{formatPrice(discountPriceCents)}</span>
                      <span className="product-original-price" style={{ fontSize: '16px' }}>
                        {formatPrice(priceCents)}
                      </span>
                    </>
                  ) : (
                    formatPrice(priceCents)
                  )}
                </div>

                <div className="product-detail-stock">
                  {avail === 'Coming Soon' || avail === 'Discontinued' ? (
                    <span className="stock-pill stock-low">{avail}</span>
                  ) : stock <= 0 ? (
                    <span className="stock-pill stock-out">
                      {canBackorder ? 'Available on Backorder' : 'Out of Stock'}
                    </span>
                  ) : stock <= (selectedVariant?.lowStockThreshold ?? product.lowStockThreshold ?? 10) ? (
                    <span className="stock-pill stock-low">Low Stock ({stock} left)</span>
                  ) : (
                    <span className="stock-pill stock-in">In Stock ({stock} available)</span>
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
                    disabled={isBlocked}
                    aria-label="Select quantity"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
                      .filter((n) => canBackorder || n <= Math.max(1, stock))
                      .map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                  </select>

                  <button
                    type="button"
                    className="button-primary product-detail-add-btn"
                    disabled={adding || isBlocked}
                    onClick={handleAdd}
                  >
                    {requiresVariantSelection ? 'Choose an option' : isBlocked ? avail : adding ? 'Adding...' : 'Add to Cart'}
                  </button>
                </div>

                {isBlocked && !requiresVariantSelection && stock <= 0 && !canBackorder && (
                  <button type="button" className="button-secondary product-notify-button" disabled={notifying} onClick={handleNotifyMe}>
                    {notifying ? 'Saving request…' : 'Notify me when available'}
                  </button>
                )}
                {notifyFeedback && <p role="status" className="product-notify-feedback">{notifyFeedback}</p>}

                {added && (
                  <div className="added-to-cart" style={{ opacity: 1, marginTop: '12px', color: '#198754' }}>
                    <img src="/images/icons/checkmark.png" alt="Added" />
                    Added to cart
                  </div>
                )}

                <div style={{ marginTop: '18px' }}>
                  <Link
                    to={`/support?category=Product&productId=${encodeURIComponent(product.id)}`}
                    className="link-primary"
                    style={{ fontSize: '14px', textDecoration: 'none' }}
                  >
                    Have a question about this product? Ask Support &rarr;
                  </Link>
                </div>
              </div>
            </div>

            {related.length > 0 && (
              <div style={{ marginTop: '36px' }}>
                <h2 style={{ fontSize: '20px', marginBottom: '14px' }}>Related Products</h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '16px' }}>
                  {related.map((rel) => (
                    <Link
                      key={rel.id}
                      to={`/products/${rel.id}`}
                      className="related-product-card"
                      style={{
                        borderRadius: '8px',
                        padding: '14px',
                        textDecoration: 'none',
                        color: 'inherit'
                      }}
                    >
                      <div style={{ height: '130px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '10px' }}>
                        <img
                          src={`/${String(rel.image || '').replace(/^\//, '')}`}
                          alt={rel.name}
                          style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                        />
                      </div>
                      <div style={{ fontSize: '14px', fontWeight: 600, marginBottom: '6px' }}>{rel.name}</div>
                      <div style={{ fontSize: '14px', fontWeight: 700, color: '#198754' }}>
                        {formatPrice(rel.discountPriceCents && rel.discountPriceCents < rel.priceCents ? rel.discountPriceCents : rel.priceCents)}
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
