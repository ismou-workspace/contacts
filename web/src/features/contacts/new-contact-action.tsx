import { MainAction } from '@ismou-workspace/ui';
import { UserPlusIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { useMessages } from '../../translations';
import { NewContactDialog } from './new-contact-dialog';
import { useCreatableProviders } from './use-contact-abilities';
import { useContactLocation } from './use-contact-location';

/**
 * The app's main action, at the head of the sidebar on every page, where some provider takes
 * new contacts: opens the creation dialog, then the created contact.
 */
export function NewContactAction() {
  const t = useMessages();
  const [open, setOpen] = useState(false);
  const { openContact } = useContactLocation();
  const providers = useCreatableProviders();
  return (
    <>
      <MainAction
        label={t.contacts.create.action}
        icon={<UserPlusIcon />}
        onClick={() => setOpen(true)}
      />
      <NewContactDialog
        open={open}
        onOpenChange={setOpen}
        providers={providers}
        onCreated={openContact}
      />
    </>
  );
}
