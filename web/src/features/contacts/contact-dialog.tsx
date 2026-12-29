import { isHomeSource, useAppSession, useUndoable } from '@ismou-workspace/app-react';
import { contactInputOf } from '@ismou-workspace/contacts-contracts';
import { useFormatLocale } from '@ismou-workspace/translations/react';
import {
  Button,
  Dialog,
  Field,
  IconButton,
  More,
  Select,
  TextArea,
  TypedField,
} from '@ismou-workspace/ui';
import { PlusIcon, TagIcon, XIcon } from '@phosphor-icons/react';
import { type FormEvent, useId, useState } from 'react';
import { useNavigate } from 'react-router';
import { personPath } from '../../app.paths';
import { useMessages } from '../../translations';
import { carried, useLabelActions, useLabels } from '../labels/use-labels';
import { AddressDialog } from '../person/address-dialog';
import { DateDialog } from '../person/date-dialog';
import { kindChoices, TEXT_LISTS, type TextList } from '../person/list-edits';
import type { NewContactPrefill } from '../shell/contacts-dialogs';
import { contactDisplayName } from './contact-display-name';
import type { ContactEntity } from './contact-entity';
import {
  FIELD_LIMITS,
  type FormValues,
  formProblems,
  formValuesOf,
  inputOf,
  patchFrom,
  type Row,
  rowId,
  type TextFieldName,
  textRow,
} from './contact-form';
import { addressLine, dateWords } from './contact-words';
import { useContactOperations, useFailure } from './use-contact-operations';
import { useContacts } from './use-contacts';

const NAME_FIELDS: TextFieldName[] = [
  'prefix',
  'suffix',
  'middleName',
  'phoneticFirstName',
  'phoneticMiddleName',
  'phoneticLastName',
];
const WORK_FIELDS: TextFieldName[] = ['nickname', 'jobTitle', 'company', 'department', 'note'];

/** New contact, or every field of one. */
export function ContactDialog({
  contact,
  prefill,
  onClose,
}: {
  contact?: ContactEntity;
  prefill?: NewContactPrefill;
  /** `added`: a new contact was made, and its page is shown. */
  onClose: (added?: boolean) => void;
}) {
  const t = useMessages();
  const dates = useFormatLocale();
  const navigate = useNavigate();
  const { appId } = useAppSession();
  const { sources } = useContacts();
  const { labels } = useLabels();
  const labelActions = useLabelActions();
  const operations = useContactOperations();
  const { done } = useUndoable();
  const fail = useFailure();
  const [first] = useState(() => formValuesOf(contact?.data, prefill));
  const [values, setValues] = useState<FormValues>(first);
  const [firstLabels] = useState(() =>
    contact
      ? labels.filter((label) => carried(label, [contact]) === 'all').map(({ id }) => id)
      : [],
  );
  const [chosenLabels, setChosenLabels] = useState<string[]>(firstLabels);
  const writable = sources.filter((source) => source.writable);
  const [sourceKey, setSourceKey] = useState<string>();
  const source = writable.find(({ key }) => key === sourceKey) ?? writable[0];
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [open, setOpen] = useState<{ kind: 'address' | 'date'; row?: Row }>();
  const form = useId();
  const problems = submitted ? formProblems(values) : new Map();
  const dirty =
    JSON.stringify(inputOf(values)) !== JSON.stringify(inputOf(first)) ||
    chosenLabels.join() !== firstLabels.join();

  const errorOf = (key: string) => {
    const found = problems.get(key);
    if (!found) return undefined;
    return {
      firstName: t.errors.firstName,
      length: t.errors.length(found.max),
      email: t.errors.email,
      phone: t.errors.phone,
    }[found.problem as 'firstName' | 'length' | 'email' | 'phone'];
  };
  const close = () => (dirty ? setDiscarding(true) : onClose());
  const set = (name: TextFieldName, value: string) => setValues({ ...values, [name]: value });
  const setRow = (id: string, next: Row | undefined) =>
    setValues({
      ...values,
      rows: values.rows.flatMap((row) => (row.id === id ? (next ? [next] : []) : [row])),
    });
  const addRow = (row: Row) => setValues({ ...values, rows: [...values.rows, row] });
  const add = (list: TextList | 'addresses' | 'dates') => {
    if (values.rows.filter((row) => row.list === list).length >= 20) {
      return done({ message: t.errors.count });
    }
    if (list === 'addresses') return setOpen({ kind: 'address' });
    if (list === 'dates') return setOpen({ kind: 'date' });
    addRow(textRow(list));
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (formProblems(values).size > 0) return;
    setBusy(true);
    const input = inputOf(values);
    try {
      if (contact) await saveChanges(contact, input);
      else await create(input);
      onClose(!contact);
    } catch (error) {
      fail(error, contact ? t.form.saveFailed : t.form.createFailed);
      setBusy(false);
    }
  }

  async function saveChanges(existing: ContactEntity, input: ReturnType<typeof inputOf>) {
    const change = patchFrom(existing.data, input);
    const before = Object.fromEntries(
      Object.keys(change).map((key) => [key, contactInputOf(existing.data)[key as TextFieldName]]),
    ) as typeof change;
    const saved = Object.keys(change).length ? await operations.patch(existing, change) : existing;
    for (const label of labels) {
      const on = chosenLabels.includes(label.id);
      if (on !== firstLabels.includes(label.id)) await labelActions.apply(label, [saved], on);
    }
    if (Object.keys(change).length) {
      done({ message: t.toasts.saved, undo: () => operations.patch(saved, before) });
    }
  }

  async function create(input: ReturnType<typeof inputOf>) {
    if (!source) throw new Error(t.states.offline);
    const created = await operations.create(source.providerId, input);
    const name = contactDisplayName(created.data);
    let message = t.toasts.added(name);
    try {
      for (const label of labels) {
        if (chosenLabels.includes(label.id)) await labelActions.apply(label, [created], true);
      }
    } catch {
      message = t.toasts.addedWithoutLabels;
    }
    navigate(personPath(created));
    done({ message, undo: () => operations.remove([created]) });
  }

  const textField = (name: TextFieldName, label: string, placeholder?: string) => (
    <Field
      label={label}
      value={values[name]}
      error={errorOf(name)}
      maxLength={FIELD_LIMITS[name] + 1}
      {...(placeholder && { placeholder })}
      {...(name === 'firstName' && { autoFocus: true })}
      onChange={(event) => set(name, event.target.value)}
    />
  );

  const removeButton = (row: Row) => (
    <IconButton
      icon={XIcon}
      weight="bold"
      label={t.common.remove}
      onClick={() => setRow(row.id, undefined)}
    />
  );

  const rowField = (row: Row) => {
    if (row.list === 'addresses') {
      return (
        <div key={row.id} className="flex items-end gap-1">
          <div className="min-w-0 flex-1">
            <span className="mb-2 block font-medium">{t.form.address}</span>
            <Button wide onClick={() => setOpen({ kind: 'address', row })}>
              <span className="truncate">
                {addressLine({
                  ...row.address,
                  poBox: row.address.poBox || null,
                }) || t.form.addressEmpty}
              </span>
            </Button>
          </div>
          {removeButton(row)}
        </div>
      );
    }
    if (row.list === 'dates') {
      const { date } = row;
      return (
        <div key={row.id} className="flex items-end gap-1">
          <div className="min-w-0 flex-1">
            <span className="mb-2 block font-medium">
              {date.type === 'custom' && date.label ? date.label : t.kinds.dates[date.type]}
            </span>
            <Button wide onClick={() => setOpen({ kind: 'date', row })}>
              {dateWords(date.date, dates)}
            </Button>
          </div>
          {removeButton(row)}
        </div>
      );
    }
    const spec = TEXT_LISTS[row.list];
    return (
      <div key={row.id} className="grid gap-2">
        <div className="flex items-start gap-1">
          <TypedField<string>
            className="flex-1"
            label={spec.title(t)}
            hideLabel
            placeholder={spec.title(t)}
            type={spec.input}
            value={row.value}
            error={errorOf(row.id)}
            kinds={kindChoices<string>(spec.kinds, spec.words(t), t.kinds.custom)}
            kind={row.type}
            onKindChange={(type) => setRow(row.id, { ...row, type })}
            onChange={(event) => setRow(row.id, { ...row, value: event.target.value })}
            end={
              <IconButton
                icon={XIcon}
                weight="bold"
                label={t.common.remove}
                // The field's own end: a hit area that sits in its padding.
                className="hit -mr-4 size-9"
                onClick={() => setRow(row.id, undefined)}
              />
            }
          />
        </div>
        {row.type === 'custom' && (
          <Field
            label={t.kinds.phones.custom}
            value={row.label}
            maxLength={60}
            onChange={(event) => setRow(row.id, { ...row, label: event.target.value })}
          />
        )}
      </div>
    );
  };

  const failedIn = (names: TextFieldName[]) => names.some((name) => problems.has(name));
  const filled = (names: TextFieldName[]) => names.some((name) => first[name]);
  const pairs = 'grid grid-cols-2 gap-4 phone:grid-cols-1';
  const adds = [
    ['phones', t.form.phone],
    ['emails', t.form.email],
    ['addresses', t.form.address],
    ['dates', t.form.date],
    ['websites', t.form.website],
    ['relations', t.form.relation],
  ] as const;

  return (
    <>
      <Dialog
        open
        wide
        onClose={close}
        title={contact ? t.form.editTitle : t.form.newTitle}
        actions={
          <>
            <Button onClick={close}>{t.common.cancel}</Button>
            <Button variant="ink" type="submit" form={form} busy={busy}>
              {contact ? t.common.save : t.common.add}
            </Button>
          </>
        }
      >
        <form id={form} onSubmit={submit} noValidate className="grid gap-4">
          <div className="grid grid-cols-2 gap-4">
            {textField('firstName', t.form.firstName)}
            {textField('lastName', t.form.lastName)}
          </div>
          <fieldset className="grid gap-4">
            <legend className="mb-2 font-medium">{t.form.details}</legend>
            {values.rows.map(rowField)}
            <div className="flex flex-wrap gap-2">
              {adds.map(([list, label]) => (
                <Button key={list} size="small" icon={PlusIcon} onClick={() => add(list)}>
                  {label}
                </Button>
              ))}
            </div>
          </fieldset>
          {!contact && writable.length > 1 && source && (
            <Select
              label={t.form.saveTo}
              value={source.key}
              options={writable.map((one) => ({
                value: one.key,
                label: isHomeSource(one, appId) ? t.form.home : one.name,
              }))}
              onChange={setSourceKey}
            />
          )}
          <More label={t.form.moreNames} open={failedIn(NAME_FIELDS) || filled(NAME_FIELDS)}>
            <div className={pairs}>
              {textField('prefix', t.form.title, t.form.titleExample)}
              {textField('suffix', t.form.suffix, t.form.suffixExample)}
            </div>
            {textField('middleName', t.form.middleName)}
            <div className="grid grid-cols-3 gap-4 phone:grid-cols-1">
              {textField('phoneticFirstName', t.form.phoneticFirst)}
              {textField('phoneticMiddleName', t.form.phoneticMiddle)}
              {textField('phoneticLastName', t.form.phoneticLast)}
            </div>
          </More>
          <More label={t.form.moreWork} open={failedIn(WORK_FIELDS) || filled(WORK_FIELDS)}>
            {textField('nickname', t.form.nickname)}
            <div className={pairs}>
              {textField('jobTitle', t.form.jobTitle)}
              {textField('company', t.form.company)}
            </div>
            {textField('department', t.form.department)}
            <TextArea
              label={t.form.notes}
              value={values.note}
              error={errorOf('note')}
              onChange={(event) => set('note', event.target.value)}
            />
            {labels.length > 0 && (
              <fieldset>
                <legend className="mb-2 font-medium">{t.form.labels}</legend>
                <div className="flex flex-wrap gap-2">
                  {labels.map((label) => {
                    const on = chosenLabels.includes(label.id);
                    return (
                      <Button
                        key={label.id}
                        size="small"
                        variant={on ? 'ink' : 'mist'}
                        icon={TagIcon}
                        aria-pressed={on}
                        onClick={() =>
                          setChosenLabels(
                            on
                              ? chosenLabels.filter((id) => id !== label.id)
                              : [...chosenLabels, label.id],
                          )
                        }
                      >
                        {label.name}
                      </Button>
                    );
                  })}
                </div>
              </fieldset>
            )}
          </More>
        </form>
      </Dialog>
      {open?.kind === 'address' && (
        <AddressDialog
          {...(open.row?.list === 'addresses' && {
            address: {
              ...open.row.address,
              street: open.row.address.street || null,
              postalCode: open.row.address.postalCode || null,
              city: open.row.address.city || null,
              region: open.row.address.region || null,
              country: open.row.address.country || null,
              neighborhood: open.row.address.neighborhood || null,
              poBox: open.row.address.poBox || null,
            },
          })}
          onClose={() => setOpen(undefined)}
          onSave={(address) => {
            if (open.row) setRow(open.row.id, { id: open.row.id, list: 'addresses', address });
            else addRow({ id: rowId(), list: 'addresses', address });
            setOpen(undefined);
          }}
        />
      )}
      {open?.kind === 'date' && (
        <DateDialog
          {...(open.row?.list === 'dates' && { value: open.row.date })}
          birthday={
            values.rows.find((row) => row.list === 'dates' && row.date.type === 'birthday')
              ? (inputOf(values).birthday ?? null)
              : null
          }
          onClose={() => setOpen(undefined)}
          onSave={(date) => {
            const id = open.row?.id ?? rowId();
            const others = values.rows.filter(
              (row) =>
                row.id !== id &&
                !(date.type === 'birthday' && row.list === 'dates' && row.date.type === 'birthday'),
            );
            const next: Row = { id, list: 'dates', date };
            setValues({
              ...values,
              rows: open.row
                ? values.rows.flatMap((row) =>
                    row.id === id ? [next] : others.includes(row) ? [row] : [],
                  )
                : [...others, next],
            });
            setOpen(undefined);
          }}
        />
      )}
      <Dialog
        open={discarding}
        onClose={() => setDiscarding(false)}
        title={t.form.discardTitle}
        actions={
          <>
            <Button onClick={() => setDiscarding(false)}>{t.form.keepEditing}</Button>
            <Button variant="danger" onClick={() => onClose()}>
              {t.form.discard}
            </Button>
          </>
        }
      />
    </>
  );
}
