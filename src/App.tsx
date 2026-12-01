import { RouterProvider } from 'react-router-dom'
import { router } from './presentation/router/routes'
import { useSyncLoop } from './presentation/hooks/useSyncLoop'
import { usePrefsEffect } from './presentation/hooks/usePrefsEffect'
import { UpdatePrompt } from './presentation/components/layout/UpdatePrompt'

export function App() {
  useSyncLoop()
  usePrefsEffect()
  return (
    <>
      <RouterProvider router={router} />
      <UpdatePrompt />
    </>
  )
}
