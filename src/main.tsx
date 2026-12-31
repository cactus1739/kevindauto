import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { loadOnlineCatalog } from './lib/onlineCatalog'
import './index.css'

async function start() {
  await loadOnlineCatalog()
  const { default: App } = await import('./App.tsx')
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
}
void start()
