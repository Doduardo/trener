import '@fontsource-variable/inter'
import '@fontsource-variable/space-grotesk'
import '@fontsource/orbitron/800.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import { startTheme } from './lib/theme'
import './index.css'

// Keeps the app working offline and installs updates in the background.
registerSW({ immediate: true })
startTheme()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
