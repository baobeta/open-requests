import './allowStrictSecurityPolicy.ts'
import '@fontsource-variable/schibsted-grotesk/wght.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import './page.css'

const container = document.getElementById('page')
if (container)
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
