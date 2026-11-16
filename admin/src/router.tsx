import { createBrowserRouter, Navigate } from 'react-router'
import { App } from './App'
import { ItemEditorRoute, ItemsRoute, SettingsRoute, SourceRoute } from './RouteViews'
import { TagsPage } from './TagsPage'

// Admin routes:
//   /                      songs list
//   /items/new?kind=…      new item
//   /items/<id>            edit an item (a song: its first platform tab)
//   /items/<id>/<tab>      a song's tab: youtube, tiktok, instagram… or site (We Sang)
//   /items/<id>/<tab>/<post>  one of the song's posts on that platform
//   /items/import/<platform>  new song from one of the platform's videos (youtube, instagram)
//   /tags                  the tag library (docs/tags.md)
//   /settings              site settings, platform order, connected accounts (?connect=<OAuth result>)
// The Worker serves index.html for every non-API path.
export const router = createBrowserRouter([
  {
    path: '/',
    element: <App />,
    children: [
      { index: true, element: <ItemsRoute /> },
      { path: 'items/import', element: <Navigate to="/items/import/youtube" replace /> },
      { path: 'items/import/:platform', element: <SourceRoute /> },
      { path: 'items/:id', element: <ItemEditorRoute /> },
      { path: 'items/:id/:tab', element: <ItemEditorRoute /> },
      { path: 'items/:id/:tab/:post', element: <ItemEditorRoute /> },
      { path: 'tags', element: <TagsPage /> },
      { path: 'settings', element: <SettingsRoute /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])
