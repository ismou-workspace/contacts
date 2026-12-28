import { EntityShareDialog, entityTarget, useDirectoryAccounts } from '@ismou-workspace/app-react';
import type { Label } from '@ismou-workspace/contacts-contracts/api';
import { Button, Dialog } from '@ismou-workspace/ui';
import { useMemo, useRef, useState } from 'react';
import { Outlet, useNavigate } from 'react-router';
import { CONTACT_WEB_PATHS } from '../../app.paths';
import { useMessages } from '../../translations';
import { useContactsBarContext } from '../bar/use-contacts-context';
import { ContactDialog } from '../contacts/contact-dialog';
import { contactDisplayName } from '../contacts/contact-display-name';
import type { ContactEntity } from '../contacts/contact-entity';
import { useContactOperations } from '../contacts/use-contact-operations';
import { DuplicatesDialog } from '../duplicates/duplicates-dialog';
import { ImportProgressContext } from '../imports/import-progress';
import { useImport } from '../imports/use-import';
import { LabelDialog } from '../labels/label-dialog';
import { useMove } from '../moves/use-move';
import { PhotoDialog } from '../photo/photo-dialog';
import {
  type ContactsDialogs,
  ContactsDialogsContext,
  type NewContactPrefill,
} from './contacts-dialogs';

type Opened =
  | { kind: 'new'; prefill?: NewContactPrefill; onClose?: () => void }
  | { kind: 'edit'; contact: ContactEntity }
  | { kind: 'label'; label?: Label; contacts: readonly ContactEntity[] }
  | { kind: 'share'; contact: ContactEntity }
  | { kind: 'photo'; contact: ContactEntity }
  | { kind: 'leave'; contact: ContactEntity }
  | { kind: 'duplicates'; onClose?: () => void };

/** Every page inside the dialogs the app opens: one of each, wherever it was asked from. */
export function ContactsShell() {
  const [opened, setOpened] = useState<Opened>();
  const moving = useMove();
  const importing = useImport();
  // These two change with what they hold; the dialogs' own identity doesn't.
  const latest = useRef({ moving, importing });
  latest.current = { moving, importing };
  const dialogs = useMemo<ContactsDialogs>(
    () => ({
      newContact: (prefill, onClose) => setOpened({ kind: 'new', prefill, onClose }),
      editContact: (contact) => setOpened({ kind: 'edit', contact }),
      editLabel: (label, contacts = []) => setOpened({ kind: 'label', label, contacts }),
      share: (contact) => setOpened({ kind: 'share', contact }),
      photo: (contact) => setOpened({ kind: 'photo', contact }),
      leave: (contact) => setOpened({ kind: 'leave', contact }),
      duplicates: (onClose) => setOpened({ kind: 'duplicates', onClose }),
      move: (contacts, to) => latest.current.moving.move(contacts, to),
      importContacts: () => latest.current.importing.pick(),
    }),
    [],
  );
  const close = () => setOpened(undefined);

  return (
    <ContactsDialogsContext.Provider value={dialogs}>
      <ImportProgressContext.Provider value={importing.pill}>
        <BarContext />
        <Outlet />
        {opened && <Dialogs opened={opened} close={close} />}
        {moving.dialog}
        {importing.input}
      </ImportProgressContext.Provider>
    </ContactsDialogsContext.Provider>
  );
}

function BarContext() {
  useContactsBarContext();
  return null;
}

function Dialogs({ opened, close }: { opened: Opened; close: () => void }) {
  const t = useMessages();
  const navigate = useNavigate();
  switch (opened.kind) {
    case 'new':
      return (
        <ContactDialog
          {...(opened.prefill && { prefill: opened.prefill })}
          onClose={(added) => {
            close();
            if (!added) opened.onClose?.();
          }}
        />
      );
    case 'edit':
      return <ContactDialog contact={opened.contact} onClose={close} />;
    case 'label':
      return <LabelDialog label={opened.label} contacts={opened.contacts} onClose={close} />;
    case 'photo':
      return <PhotoDialog contact={opened.contact} onClose={close} />;
    case 'duplicates':
      return (
        <DuplicatesDialog
          onClose={() => {
            close();
            opened.onClose?.();
          }}
        />
      );
    case 'share':
      return (
        <EntityShareDialog
          open
          onClose={close}
          title={t.share.title(contactDisplayName(opened.contact.data))}
          text={t.share.text}
          targets={[entityTarget(opened.contact)]}
          onLeft={() => navigate(CONTACT_WEB_PATHS.all)}
        />
      );
    case 'leave':
      return <LeaveDialog contact={opened.contact} close={close} />;
  }
}

/** Only its owner can give a shared contact back: leaving asks first. */
function LeaveDialog({ contact, close }: { contact: ContactEntity; close: () => void }) {
  const t = useMessages();
  const navigate = useNavigate();
  const { remove } = useContactOperations();
  const owner = useDirectoryAccounts([contact.ownerId]).get(contact.ownerId);
  return (
    <Dialog
      open
      onClose={close}
      title={t.remove.title(contactDisplayName(contact.data))}
      actions={
        <>
          <Button onClick={close}>{t.remove.keep}</Button>
          <Button
            variant="danger"
            onClick={() => {
              close();
              void remove([contact]);
              navigate(CONTACT_WEB_PATHS.all);
            }}
          >
            {t.remove.remove}
          </Button>
        </>
      }
    >
      <p>{t.remove.text(owner?.name ?? t.list.someone)}</p>
    </Dialog>
  );
}
