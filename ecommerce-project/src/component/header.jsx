import { useEffect, useState } from 'react'
import './header.css'
import { Link } from 'react-router'
import { useCart } from '../context/CartContext'

export function Header({ onSearch, searchTerm = '' }) {
  const { totalQuantity } = useCart()
  const [draftSearchTerm, setDraftSearchTerm] = useState(searchTerm)

  useEffect(() => {
    setDraftSearchTerm(searchTerm)
  }, [searchTerm])

  function handleSearchSubmit() {
    if (onSearch) {
      onSearch(draftSearchTerm.trim())
    }
  }

  return (
    <>
      <div className="header">
        <div className="left-section">
          <Link to="/" className="header-link">
            <img className="logo" src="/images/logo-white.png" alt="Logo" />
            <img className="mobile-logo" src="/images/mobile-logo-white.png" alt="Mobile Logo" />
          </Link>
        </div>

        <form
          className="middle-section"
          onSubmit={(event) => {
            event.preventDefault();
            handleSearchSubmit();
          }}
        >
          <input
            className="search-bar"
            type="text"
            placeholder="Search"
            value={draftSearchTerm}
            onChange={(event) => setDraftSearchTerm(event.target.value)}
          />

          <button className="search-button" type="submit">
            <img className="search-icon" src="/images/icons/search-icon.png" alt="Search" />
          </button>
        </form>

        <div className="right-section">
          <Link className="orders-link header-link" to="/orders">
            <span className="orders-text">Orders</span>
          </Link>

          <Link className="cart-link header-link" to="/checkout">
            <img className="cart-icon" src="/images/icons/cart-icon.png" alt="Cart" />
            <div className="cart-quantity">{totalQuantity}</div>
            <div className="cart-text">Cart</div>
          </Link>
        </div>
      </div>
    </>
  )
}
