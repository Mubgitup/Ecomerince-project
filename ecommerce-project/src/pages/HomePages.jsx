import { useEffect, useRef, useState } from 'react'
import '../component/header.css'
import './HomePages.css'
import { Header } from '../component/header'
import { getProducts } from '../api.js'
import { useCart } from '../context/CartContext'

// Small inline placeholder shown when a product image fails to load.
const IMAGE_FALLBACK =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><rect width="100%" height="100%" fill="#f0f0f0"/><text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" fill="#999" font-size="14" font-family="sans-serif">No image</text></svg>'
  )

function formatPrice(priceCents) {
  return `$${(priceCents / 100).toFixed(2)}`
}

export function HomePages() {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [productsError, setProductsError] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedQuantities, setSelectedQuantities] = useState({})
  const [addedIds, setAddedIds] = useState(new Set())
  const [addingIds, setAddingIds] = useState(new Set())
  const addedTimers = useRef({})
  const { addToCart } = useCart()

  useEffect(() => {
    let ignore = false

    async function loadProducts() {
      setLoading(true)
      try {
        const data = await getProducts(searchTerm)
        if (!ignore) {
          if (!Array.isArray(data)) {
            throw new Error('The products API returned an invalid response.')
          }
          setProducts(data)
          setProductsError('')
        }
      } catch (error) {
        console.error('Failed to load products:', error)
        if (!ignore) {
          setProductsError('Unable to load products. Make sure the backend is running, then refresh the page.')
        }
      } finally {
        if (!ignore) {
          setLoading(false)
        }
      }
    }

    loadProducts()
    return () => {
      ignore = true
      Object.values(addedTimers.current).forEach(clearTimeout)
      addedTimers.current = {}
    }
  }, [searchTerm])

  function handleSearch(term) {
    setSearchTerm(term)
  }

  function handleClearSearch() {
    setSearchTerm('')
  }

  function handleQuantityChange(productId, event) {
    const quantity = Number(event.target.value)
    if (Number.isInteger(quantity) && quantity >= 1 && quantity <= 10) {
      setSelectedQuantities((prev) => ({ ...prev, [productId]: quantity }))
    }
  }

  async function handleAddToCart(productId) {
    if (addingIds.has(productId)) {
      return
    }
    const quantity = selectedQuantities[productId] || 1
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
      setProductsError('Quantity must be between 1 and 10.')
      return
    }

    setAddingIds((prev) => new Set(prev).add(productId))

    const success = await addToCart(productId, quantity)

    setAddingIds((prev) => {
      const next = new Set(prev)
      next.delete(productId)
      return next
    })

    if (success) {
      setAddedIds((prev) => new Set(prev).add(productId))
      clearTimeout(addedTimers.current[productId])
      addedTimers.current[productId] = setTimeout(() => {
        setAddedIds((prev) => {
          const next = new Set(prev)
          next.delete(productId)
          return next
        })
        delete addedTimers.current[productId]
      }, 2000)
    }
  }

  const isFiltered = searchTerm.trim().length > 0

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
            return (
              <div key={product.id} className="product-container">
                <div className="product-image-container">
                  <img
                    className="product-image"
                    src={product.image}
                    alt={product.name}
                    onError={(event) => {
                      event.currentTarget.onerror = null
                      event.currentTarget.src = IMAGE_FALLBACK
                    }}
                  />
                </div>

                <div className="product-name limit-text-to-2-lines">{product.name}</div>

                <div className="product-rating-container">
                  <img
                    className="product-rating-stars"
                    src={`images/ratings/rating-${Math.round(product.rating.stars) * 10}.png`}
                    alt={`${product.rating.stars} stars`}
                  />
                  <div className="product-rating-count link-primary">{product.rating.count}</div>
                </div>

                <div className="product-price">{formatPrice(product.priceCents)}</div>

                <div className="product-quantity-container">
                  <select
                    value={selectedQuantities[product.id] || 1}
                    onChange={(event) => handleQuantityChange(product.id, event)}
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
                  <img src="images/icons/checkmark.png" alt="Added" />
                  Added
                </div>

                <button
                  className="add-to-cart-button button-primary"
                  type="button"
                  disabled={addingIds.has(product.id)}
                  onClick={() => handleAddToCart(product.id)}
                >
                  {addingIds.has(product.id) ? 'Adding...' : 'Add to Cart'}
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}
