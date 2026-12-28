import { AppAccount } from '@ismou-workspace/app-react';
import { AppPage, Button, Empty, PageHead } from '@ismou-workspace/ui';
import { useNavigate } from 'react-router';
import { CONTACT_WEB_PATHS } from '../app.paths';
import { Gone } from '../features/shell/page-states';
import { ContactsBar } from '../features/shell/places-page';
import { useMessages } from '../translations';

export function NotFoundPage() {
  const t = useMessages();
  const navigate = useNavigate();
  return (
    <AppPage
      head={
        <PageHead
          title={t.places.all}
          onBack={() => navigate(CONTACT_WEB_PATHS.home)}
          account={<AppAccount />}
        />
      }
      bar={<ContactsBar />}
    >
      <Gone what="page" />
    </AppPage>
  );
}

/** A rendering that failed: outside the shell, so without its bar or dialogs. */
export function ErrorPage() {
  const t = useMessages();
  return (
    <Empty
      title={t.states.failedTitle}
      action={
        <Button variant="ink" onClick={() => window.location.reload()}>
          {t.common.retry}
        </Button>
      }
    />
  );
}
