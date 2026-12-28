import type { RouteObject } from 'react-router';
import { CONTACT_WEB_PATHS } from './app.paths';
import { ContactsShell } from './features/shell/contacts-shell';
import { AllPage } from './pages/all.page';
import { ErrorPage, NotFoundPage } from './pages/error.page';
import { FavouritesPage } from './pages/favourites.page';
import { HomePage } from './pages/home.page';
import { LabelPage } from './pages/label.page';
import { LabelsPage } from './pages/labels.page';
import { PersonRoute } from './pages/person.page';

export const appRoutes: RouteObject[] = [
  {
    Component: ContactsShell,
    ErrorBoundary: ErrorPage,
    children: [
      { path: CONTACT_WEB_PATHS.home, Component: HomePage },
      { path: CONTACT_WEB_PATHS.favourites, Component: FavouritesPage },
      { path: CONTACT_WEB_PATHS.all, Component: AllPage },
      { path: CONTACT_WEB_PATHS.new, Component: AllPage },
      { path: CONTACT_WEB_PATHS.duplicates, Component: AllPage },
      { path: CONTACT_WEB_PATHS.labels, Component: LabelsPage },
      { path: CONTACT_WEB_PATHS.label, Component: LabelPage },
      { path: CONTACT_WEB_PATHS.contact, Component: PersonRoute },
      { path: '*', Component: NotFoundPage },
    ],
  },
];
