import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import Overlay from './Overlay'
import './overlay.css'
import { readSettings } from './settings'

const settings = readSettings()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Overlay settings={settings} />
  </StrictMode>,
)
