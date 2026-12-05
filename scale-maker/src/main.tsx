import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ImpactPreview } from './ui/ImpactPreview'
import { RankingPreview } from './ui/RankingPreview'
import { DefeatPreview } from './ui/DefeatPreview'
import { FillPreview } from './ui/FillPreview'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* ?impact = the impact video's preview (src/ui/ImpactPreview.tsx) */}
    {/* ?ranking = the TOP 11 BIGGEST BLACK HOLES ranking video (src/ui/RankingPreview.tsx) */}
    {/* ?defeat = WHAT CAN DEFEAT A BLACK HOLE? (src/ui/DefeatPreview.tsx) */}
    {/* ?fill=<story> = a FILL video (src/ui/FillPreview.tsx) */}
    {new URLSearchParams(window.location.search).has('fill') ? <FillPreview /> : new URLSearchParams(window.location.search).has('defeat') ? <DefeatPreview /> : new URLSearchParams(window.location.search).has('ranking') ? <RankingPreview /> : new URLSearchParams(window.location.search).has('impact') ? <ImpactPreview /> : <App />}
  </StrictMode>,
)
