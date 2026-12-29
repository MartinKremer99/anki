import '@fontsource-variable/archivo/wdth.css'
import '@fontsource-variable/literata/opsz.css'
import './app.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'

// A new version is taken over on the start screen only, never while she learns or writes.
const update = registerSW({ onNeedRefresh: () => { if (location.pathname === '/') void update(true) } })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
