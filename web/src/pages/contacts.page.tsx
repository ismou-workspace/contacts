import { cn, Panel } from '@ismou-workspace/ui';
import { Outlet } from 'react-router';
import { ContactListPanel } from '../features/contacts/contact-list-panel';
import { useContactLocation } from '../features/contacts/use-contact-location';

/**
 * The contact list in one panel, full width; once a contact is open a second panel shows it on
 * the right and the list narrows. Small screens show one panel at a time.
 */
export function ContactsPage() {
  const { selected } = useContactLocation();
  const split = selected !== undefined;

  return (
    <>
      <Panel className={cn('flex-1', split && 'hidden md:block')}>
        <ContactListPanel compact={split} />
      </Panel>
      {split && (
        <Panel appear className="flex-1">
          <Outlet />
        </Panel>
      )}
    </>
  );
}
