import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/graduate' // Pride Market wordmark lettering, bundled so it looks the same everywhere
import './index.css'
import App from './App.tsx'
import { registerServiceWorker } from './lib/push'

registerServiceWorker()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
