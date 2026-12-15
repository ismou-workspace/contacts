import {
  AppAccountMenu,
  AssistantDock,
  useHasPermission,
  useLauncherApps,
} from '@ismou-workspace/app-react';
import { CONTACT_TYPE_ID } from '@ismou-workspace/contacts-contracts';
import { typePermission } from '@ismou-workspace/contracts';
import { AppFrame, ContactsAppIcon, SidebarNavNote } from '@ismou-workspace/ui';
import { LockIcon } from '@phosphor-icons/react';
import { Link, Outlet, useLocation, useNavigationType } from 'react-router';
import { CONTACT_WEB_PATHS } from '../../app.paths';
import { useMessages } from '../../translations';
import { NewContactAction } from '../contacts/new-contact-action';
import { useCreatableProviders } from '../contacts/use-contact-abilities';
import { ContactSearchPalette } from '../search/contact-search-palette';
import { ContactsNavigation } from './contacts-navigation';

/** Tells read-only accounts why nothing is editable. */
function ReadOnlyNotice() {
  const t = useMessages();
  return (
    <SidebarNavNote asChild icon={<LockIcon />}>
      <p>{t.layout.readOnly}</p>
    </SidebarNavNote>
  );
}

export function ContactsLayout() {
  const t = useMessages();
  const canWrite = useHasPermission(typePermission(CONTACT_TYPE_ID, 'write'));
  const apps = useLauncherApps();
  const creatable = useCreatableProviders().length > 0;
  const { pathname } = useLocation();
  const navigation = useNavigationType();

  return (
    <>
      <AppFrame
        appIcon={<ContactsAppIcon />}
        appName={t.layout.appName}
        apps={apps}
        brandLink={<Link to={CONTACT_WEB_PATHS.contacts} />}
        navigation={<ContactsNavigation />}
        action={creatable ? <NewContactAction /> : undefined}
        sidebarFooter={canWrite ? undefined : <ReadOnlyNotice />}
        search={<ContactSearchPalette />}
        account={<AppAccountMenu />}
        pageKey={pathname}
        pageDirection={navigation === 'POP' ? 'back' : 'forward'}
        layout="panels"
      >
        <Outlet />
      </AppFrame>
      <AssistantDock />
    </>
  );
}
