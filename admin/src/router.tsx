import { createBrowserRouter, Navigate } from 'react-router'
import { App } from './App'
import { ImportRoute, ItemEditorRoute, ItemsRoute, PublishRoute, SettingsRoute } from './RouteViews'

// Admin routes:
//   /                      items list (?kind=profile for profiles)
//   /items/new?kind=…      new item
//   /items/<id>            edit an item
//   /items/<id>/publish    publish a song's video to platforms
//   /items/import          import from the YouTube channel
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
      { path: 'items/:id/publish', element: <PublishRoute /> },
      { path: 'settings', element: <SettingsRoute /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])
