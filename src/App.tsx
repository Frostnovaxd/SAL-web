import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { Layout } from './components/Layout';
import { ConnectPage } from './pages/ConnectPage';
import { EntryDetailPage } from './pages/EntryDetailPage';
import { ExplorerPage } from './pages/ExplorerPage';
import { FolksonomyPage } from './pages/FolksonomyPage';
import { GraphPage } from './pages/GraphPage';
import { NotFoundPage } from './pages/NotFoundPage';

const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <ExplorerPage /> },
      { path: 'graph', element: <GraphPage /> },
      { path: 'folksonomy', element: <FolksonomyPage /> },
      { path: 'entry/:leafIndex', element: <EntryDetailPage /> },
      { path: 'connect', element: <ConnectPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
