import '@fontsource-variable/inter'
import '@fontsource-variable/cinzel'
import '@fontsource/cormorant-garamond/500-italic.css'
import '@fontsource/cormorant-garamond/600.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { startPinBars } from './lib/pinBars'
import { startTheme } from './lib/theme'
import { applyUpdateWhenSafe } from './lib/update'
import './index.css'

// Keeps the app working offline. A new version is downloaded in the background and switched to
// only when that cannot interrupt anything (see lib/update.ts), never in the middle of a workout.
const updateSW = registerSW({ immediate: true, onNeedRefresh: applyUpdateWhenSafe(() => void updateSW(true)) })
startTheme()
startPinBars()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
