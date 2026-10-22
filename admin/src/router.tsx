import { createBrowserRouter, Navigate } from 'react-router'
import { App } from './App'
import { DistributeRoute, ImportRoute, ItemEditorRoute, ItemsRoute, SettingsRoute } from './RouteViews'

// Admin routes:
//   /                      items list (?kind=profile for profiles)
//   /items/new?kind=…      new item
//   /items/<id>            edit an item
//   /items/import          import from the YouTube channel
//   /distribute            upload one video to several platforms
//   /settings              site settings, platform order, connected accounts (?connect=<OAuth result>)
// The Worker serves index.html for every non-API path.
export const router = createBrowserRouter([
  {
    path: '/',
    element: <App />,
    children: [
      { index: true, element: <ItemsRoute /> },
      { path: 'items/import', element: <ImportRoute /> },
      { path: 'items/:id', element: <ItemEditorRoute /> },
      { path: 'distribute', element: <DistributeRoute /> },
      { path: 'settings', element: <SettingsRoute /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])
