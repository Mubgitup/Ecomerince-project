import {Routes,Route} from 'react-router'
import {Checkout} from './pages/Checkout'
import './App.css'
import { HomePages } from './pages/HomePages'

function App() {
  return (
    <Routes>
       <Route path="/" element={<HomePages/>}></Route>
       <Route path="cheackout" element={<Checkout/>}></Route>
       <Route path="cheackout" element={<Checkout/>}></Route>
    </Routes>
   )
}

export default App
