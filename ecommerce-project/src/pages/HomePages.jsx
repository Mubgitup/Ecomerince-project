import axios from 'axios'
import { useEffect,useState } from 'react'
import '../component/header.css'
import './HomePages.css'
import {Header} from '../component/header'
export function HomePages() {
  const [products, setProducts] =useState([]);
  const [cart, setCart] =useState([]);
  useEffect(()=>{
     //feathig or graping data from backed by useing axious
     axios.get('http://localhost:3000/api/products')
    .then((Response)=>{
         setProducts(Response.data);
    });

  axios.get('http://localhost:3000/api/cart-items')
     .then((Response)=>{
         setCart(Response.data);
     })
  },[]);
 
  
  return (
    <>
      <title>ecommerince-project</title>
      <Header cart={cart}/>
      <div className="home-page">
        <div className="products-grid">
         {products.map((products)=>{
           return(
              <div key={products.id} className="product-container">
            <div className="product-image-container">
              <img className="product-image" src={products.image} />
            </div>

            <div className="product-name limit-text-to-2-lines">
              {products.name}
             </div>

            <div className="product-rating-container">
              <img className="product-rating-stars" src={`images/ratings/rating-${(products.rating.stars)*10}.png`}/>
              <div className="product-rating-count link-primary">{products.rating.count}</div>
            </div>

            <div className="product-price">$${(products.priceCents/100).toFixed(2)}</div>

            <div className="product-quantity-container">
              <select>
                <option value="1">1</option>
                <option value="2">2</option>
                <option value="3">3</option>
                <option value="4">4</option>
                <option value="5">5</option>
                <option value="6">6</option>
                <option value="7">7</option>
                <option value="8">8</option>
                <option value="9">9</option>
                <option value="10">10</option>
              </select>
            </div>

            <div className="product-spacer"></div>

            <div className="added-to-cart">
              <img src="images/icons/checkmark.png" />
              Added
            </div>

            <button className="add-to-cart-button button-primary">Add to Cart</button>
              </div>

           )
          

         })}
        
        </div>
      </div>
    </>
  )
}