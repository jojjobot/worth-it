import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ImpactPreview } from './ui/ImpactPreview'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* ?impact = the impact video's preview (src/ui/ImpactPreview.tsx) */}
    {new URLSearchParams(window.location.search).has('impact') ? <ImpactPreview /> : <App />}
  </StrictMode>,
)
