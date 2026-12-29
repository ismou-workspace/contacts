import { useUndoable } from '@ismou-workspace/app-react';
import {
  CONTACT_LIMITS,
  CONTACT_LIST_MAX,
  type ContactAddress,
  type ContactPatch,
  contactInputOf,
} from '@ismou-workspace/contacts-contracts';
import { useFormatLocale } from '@ismou-workspace/translations/react';
import { EditLine, type MenuItem, type PersonLine } from '@ismou-workspace/ui';
import {
  BuildingsIcon,
  CakeIcon,
  EnvelopeSimpleIcon,
  GlobeIcon,
  MapPinIcon,
  NotePencilIcon,
  PhoneIcon,
  UsersIcon,
} from '@phosphor-icons/react';
import { type ReactNode, useState } from 'react';
import { useNavigate } from 'react-router';
import { personPath } from '../../app.paths';
import { useMessages } from '../../translations';
import { callUrl, useMailUrl } from '../contacts/contact-actions';
import { contactDisplayName } from '../contacts/contact-display-name';
import type { ContactEntity } from '../contacts/contact-entity';
import { addressLine, dateWords, kindWords, workWords } from '../contacts/contact-words';
import { useContacts } from '../contacts/use-contacts';
import { useContactsDialogs } from '../shell/contacts-dialogs';
import { AddressDialog, type AddressValue } from './address-dialog';
import { DateDialog, type DateValue } from './date-dialog';
import {
  changed,
  kindChoices,
  type ListValue,
  patchOf,
  problemWith,
  TEXT_LISTS,
  type TextList,
} from './list-edits';
import { useLineSave } from './use-line-save';

/** The line being edited: of which list, which one (-1: a new one). */
type Editing =
  | { list: TextList; index: number }
  | { list: 'note'; index: number }
  | { list: 'addresses' | 'dates'; index: number };

const WEB_ADDRESS = /^(https?:\/\/)?[^\s/:]+\.[^\s]{2,}$/i;

/** Only `http` and `https` are links. */
function webUrl(value: string): string | undefined {
  if (!WEB_ADDRESS.test(value)) return undefined;
  return /^https?:/i.test(value) ? value : `https://${value}`;
}

/**
 * A person's lines, each corrected where it is read: what `PersonPage` draws, the menu that adds
 * one, and the dialogs of addresses and dates.
 */
export function usePersonLines(contact: ContactEntity, editable: boolean) {
  const t = useMessages();
  const dates = useFormatLocale();
  const navigate = useNavigate();
  const { contacts } = useContacts();
  const { done } = useUndoable();
  const dialogs = useContactsDialogs();
  const mailUrl = useMailUrl();
  const save = useLineSave(contact);
  const [editing, setEditing] = useState<Editing>();
  const { data } = contact;
  const close = () => setEditing(undefined);
  const is = (list: Editing['list'], index: number) =>
    editing?.list === list && editing.index === index;

  const textEditor = (list: TextList, index: number): ReactNode => {
    const spec = TEXT_LISTS[list];
    const values = data[list] as unknown as ListValue[];
    const value = values[index];
    const words = spec.words(t);
    const store = (next: ListValue | undefined, message: string) =>
      save(patchOf(list, changed(values, index, next)), message);
    return (
      <EditLine
        key={`${list}:${index}`}
        label={spec.title(t)}
        value={value?.[spec.key] ?? ''}
        type={spec.input}
        kinds={kindChoices<string>(spec.kinds, words, t.kinds.custom)}
        kind={value?.type ?? spec.first}
        own={{ kind: 'custom', words: value?.label ?? '', max: CONTACT_LIMITS.label }}
        onClose={close}
        onKeep={async (draft) => {
          if (!draft.value) return store(undefined, t.toasts.removed);
          const problem = problemWith(t, list, draft.value);
          if (problem) throw new Error(problem);
          const type = draft.kind === 'custom' && !draft.words ? 'other' : (draft.kind ?? 'other');
          await store(
            {
              ...value,
              [spec.key]: draft.value,
              type,
              label: type === 'custom' ? draft.words : null,
            } as ListValue,
            t.toasts.saved,
          );
        }}
        {...(value && { onRemove: () => store(undefined, t.toasts.removed) })}
      />
    );
  };

  const noteEditor = () => (
    <EditLine
      label={t.person.notes}
      value={data.note ?? ''}
      lines
      onClose={close}
      onKeep={async (draft) => {
        if (draft.value.length > CONTACT_LIMITS.note) {
          throw new Error(t.errors.length(CONTACT_LIMITS.note));
        }
        await save({ note: draft.value || null }, draft.value ? t.toasts.saved : t.toasts.removed);
      }}
      {...(data.note && { onRemove: () => save({ note: null }, t.toasts.removed) })}
    />
  );

  const edit = (next: Editing) => (editable ? { onEdit: () => setEditing(next) } : {});
  const editor = (list: Editing['list'], index: number) => {
    if (!is(list, index)) return {};
    if (list === 'note') return { editor: noteEditor() };
    if (list === 'addresses' || list === 'dates') return {};
    return { editor: textEditor(list, index) };
  };

  const lines: PersonLine[] = [];
  const work = workWords(contact.data);
  if (work) {
    lines.push({
      id: 'work',
      label: t.person.work,
      value: work,
      copy: false,
      ...(editable && {
        onSelect: () => dialogs.editContact(contact),
        onEdit: () => dialogs.editContact(contact),
      }),
    });
  }
  const textLine = (list: TextList, index: number) => {
    const spec = TEXT_LISTS[list];
    const item = (data[list] as unknown as ListValue[])[index] as ListValue;
    const value = item[spec.key] ?? '';
    const kind = kindWords(spec.words(t), item as { type: string; label: string | null });
    const label =
      list === 'relations'
        ? kind
        : list === 'websites' && item.type === 'homepage'
          ? spec.title(t)
          : t.kinds.of(spec.title(t), kind);
    const url = list === 'websites' ? webUrl(value) : undefined;
    lines.push({
      id: `${list}:${index}`,
      label,
      value,
      ...(list === 'phones' && { href: callUrl(value) }),
      ...(list === 'emails' && { href: mailUrl(value) }),
      ...(url && { href: url, external: true }),
      ...(list === 'relations' && {
        onSelect: () => {
          const found = contacts.find(
            (one) => one.data.fullName === value || contactDisplayName(one.data) === value,
          );
          if (found) navigate(personPath(found), { state: { from: personPath(contact) } });
          else done({ message: t.toasts.noContactNamed });
        },
      }),
      ...edit({ list, index }),
      ...editor(list, index),
    });
  };
  const addressText = (address: ContactAddress) => addressLine(address);
  for (const index of data.phones.keys()) textLine('phones', index);
  if (is('phones', -1))
    lines.push({ id: 'phones:new', label: '', value: '', ...editor('phones', -1) });
  for (const index of data.emails.keys()) textLine('emails', index);
  if (is('emails', -1))
    lines.push({ id: 'emails:new', label: '', value: '', ...editor('emails', -1) });
  data.addresses.forEach((address, index) => {
    const text = addressText(address);
    lines.push({
      id: `addresses:${index}`,
      label: t.kinds.of(t.kinds.address, kindWords(t.kinds.addresses, address)),
      value: text,
      onSelect: () => {
        void navigator.clipboard.writeText(text).then(() => done({ message: t.toasts.copied }));
      },
      ...edit({ list: 'addresses', index }),
    });
  });
  if (data.birthday) {
    lines.push({
      id: 'birthday',
      label: t.person.birthday,
      value: dateWords(data.birthday, dates),
      ...edit({ list: 'dates', index: -2 }),
      ...(editable && { onSelect: () => setEditing({ list: 'dates', index: -2 }) }),
    });
  }
  data.dates.forEach((date, index) => {
    lines.push({
      id: `dates:${index}`,
      label: kindWords(t.kinds.dates, date),
      value: dateWords(date.date, dates),
      ...edit({ list: 'dates', index }),
      ...(editable && { onSelect: () => setEditing({ list: 'dates', index }) }),
    });
  });
  for (const index of data.websites.keys()) textLine('websites', index);
  if (is('websites', -1))
    lines.push({ id: 'websites:new', label: '', value: '', ...editor('websites', -1) });
  for (const index of data.relations.keys()) textLine('relations', index);
  if (is('relations', -1))
    lines.push({ id: 'relations:new', label: '', value: '', ...editor('relations', -1) });
  if (data.note || is('note', 0)) {
    lines.push({
      id: 'note',
      label: t.person.notes,
      value: data.note ?? '',
      ...(editable && { onSelect: () => setEditing({ list: 'note', index: 0 }) }),
      ...edit({ list: 'note', index: 0 }),
      ...editor('note', 0),
    });
  }

  /** Adds a line to a list, unless it is full. */
  const add = (list: Exclude<Editing['list'], 'note'>) => {
    const count = list === 'dates' ? data.dates.length : data[list].length;
    if (count >= CONTACT_LIST_MAX) return done({ message: t.errors.count });
    setEditing({ list, index: -1 });
  };
  const additions: MenuItem[] = [
    { id: 'phone', label: t.kinds.phone, icon: PhoneIcon, onSelect: () => add('phones') },
    { id: 'email', label: t.kinds.email, icon: EnvelopeSimpleIcon, onSelect: () => add('emails') },
    { id: 'address', label: t.kinds.address, icon: MapPinIcon, onSelect: () => add('addresses') },
    { id: 'date', label: t.kinds.date, icon: CakeIcon, onSelect: () => add('dates') },
    { id: 'website', label: t.kinds.website, icon: GlobeIcon, onSelect: () => add('websites') },
    { id: 'relation', label: t.kinds.relation, icon: UsersIcon, onSelect: () => add('relations') },
    ...(data.note
      ? []
      : [
          {
            id: 'note',
            label: t.person.notes,
            icon: NotePencilIcon,
            onSelect: () => setEditing({ list: 'note', index: 0 }),
          },
        ]),
    'line',
    {
      id: 'work',
      label: t.person.addWork,
      icon: BuildingsIcon,
      onSelect: () => dialogs.editContact(contact),
    },
  ];

  const keep = (change: ContactPatch, message: string) => {
    close();
    // A dialog is gone once it answers: a failure is said, not kept.
    return save(change, message).catch((error) => done({ message: (error as Error).message }));
  };
  const dialog = (): ReactNode => {
    if (editing?.list === 'addresses') {
      const address = data.addresses[editing.index];
      const input = contactInputOf(data).addresses ?? [];
      return (
        <AddressDialog
          {...(address && { address })}
          onClose={close}
          onSave={(next: AddressValue) =>
            void keep({ addresses: changed(input, editing.index, next) }, t.toasts.saved)
          }
          {...(address && {
            onRemove: () =>
              void keep({ addresses: changed(input, editing.index, undefined) }, t.address.removed),
          })}
        />
      );
    }
    if (editing?.list === 'dates') {
      const birthday = editing.index === -2;
      const date = data.dates[editing.index];
      const value: DateValue | undefined = birthday
        ? { date: data.birthday ?? '', type: 'birthday', label: null }
        : date;
      /** The change that takes this date out of where it was. */
      const without = (): ContactPatch =>
        birthday ? { birthday: null } : { dates: changed(data.dates, editing.index, undefined) };
      return (
        <DateDialog
          {...(value && { value })}
          birthday={data.birthday}
          onClose={close}
          onSave={(next) => {
            const change: ContactPatch =
              next.type === 'birthday'
                ? {
                    birthday: next.date,
                    ...(!birthday &&
                      date && { dates: changed(data.dates, editing.index, undefined) }),
                  }
                : {
                    ...(birthday && { birthday: null }),
                    dates: changed(data.dates, birthday ? -1 : editing.index, {
                      date: next.date,
                      type: next.type,
                      label: next.label,
                    }),
                  };
            void keep(change, t.toasts.saved);
          }}
          {...(value && { onRemove: () => void keep(without(), t.date.removed) })}
        />
      );
    }
    return null;
  };

  return { lines, additions, dialog: dialog() };
}
