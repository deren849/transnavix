import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import "leaflet/dist/leaflet.css"
import './tailwind.css'
import App from './App.tsx'

// Root React ini menjadi titik masuk aplikasi dan membungkus App dengan mode ketat.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
