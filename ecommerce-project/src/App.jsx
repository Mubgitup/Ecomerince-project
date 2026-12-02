import { Routes, Route } from 'react-router'
import { Checkout } from './pages/Checkout'
import './App.css'
import { HomePages } from './pages/HomePages'
import { Orders } from './pages/OrdersPages'
import { TrackingOrders } from './pages/TracksPage'

function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePages cart={[]} />} />
      <Route path="/checkout" element={<Checkout />} />
      <Route path="/orders" element={<Orders />} />
      <Route path="/tracking" element={<TrackingOrders />} />
    </Routes>
  )
}

export default App;
