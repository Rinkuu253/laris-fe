import { RouterProvider } from 'react-router-dom'
import { router } from './presentation/router/routes'
import { useSyncLoop } from './presentation/hooks/useSyncLoop'
import { UpdatePrompt } from './presentation/components/layout/UpdatePrompt'

export function App() {
  useSyncLoop()
  return (
    <>
      <RouterProvider router={router} />
      <UpdatePrompt />
    </>
  )
}
