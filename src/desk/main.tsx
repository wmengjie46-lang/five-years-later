import React from 'react'
import ReactDOM from 'react-dom/client'
import '../client/index.css'
import { syncOwnerFromUrl } from '../client/prototype/owner'
import { PrototypeProvider } from '../client/prototype/store'
import DeskApp from './DeskApp'

syncOwnerFromUrl()

// 桌宠的进度存在 localStorage，关掉再开还在。它和网页的进度是分开的，接后端以后再同步。
ReactDOM.createRoot(document.getElementById('desk')!).render(
  <React.StrictMode>
    <PrototypeProvider persist="local">
      <DeskApp />
    </PrototypeProvider>
  </React.StrictMode>,
)
