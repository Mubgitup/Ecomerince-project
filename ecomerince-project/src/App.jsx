import {Routes,Route} from 'react-router'
import './App.css'
import { HomePages } from './pages/HomePages'

function App() {
  return (
    <Routes>
       <Route path="/" element={<HomePages/>}></Route>
      <Route path="cheackout" element={<div>cheackout</div>}></Route>
    </Routes>
   )
}

export default App
