import { useEffect, useState } from 'react'
import FullScreenLoader from './components/brand/FullScreenLoader'
import AssistantChat from './components/chat/AssistantChat'
import { ToastProvider } from './components/ui/Toast'
import { initBackend } from './lib/backend'
import { useRoute } from './lib/router'
import CreateRoom from './pages/CreateRoom'
import Home from './pages/Home'
import RoomPage from './pages/RoomPage'

export default function App() {
  const route = useRoute()
  const [ready, setReady] = useState(false)
  useEffect(() => {
    void initBackend().then(() => setReady(true))
  }, [])
  if (!ready) return <FullScreenLoader label="Подключаемся" />
  return (
    <ToastProvider>
      {route.name === 'room' ? <RoomPage key={route.code} code={route.code} /> : route.name === 'create' ? <CreateRoom /> : <Home />}
      <AssistantChat />
    </ToastProvider>
  )
}
