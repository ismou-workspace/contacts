import {
  CONTACT_DATE_TYPES,
  CONTACT_EMAIL_TYPES,
  CONTACT_LIST_MAX,
  CONTACT_PHONE_TYPES,
  CONTACT_RELATION_TYPES,
  CONTACT_WEBSITE_TYPES,
  type ContactInput,
} from '@ismou-workspace/contacts-contracts';
import {
  Button,
  InlineDateField,
  type InlineDateFieldProps,
  InlineField,
  Stack,
} from '@ismou-workspace/ui';
import { PlusIcon, XIcon } from '@phosphor-icons/react';
import type * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import { useMessages } from '../../translations';
import type { ContactEntity } from './contact-entity';
import { ContactTypeMenu } from './contact-type-menu';
import { useSaveContact } from './use-save-contact';

/** The lists of one text and a type each. */
export type ContactValueListName = 'emails' | 'phones' | 'websites' | 'relations' | 'dates';

/** Where each list keeps its text, its types, and the type of a new value. */
const LISTS = {
  emails: { key: 'address', types: CONTACT_EMAIL_TYPES, initial: 'home', input: 'email' },
  phones: { key: 'number', types: CONTACT_PHONE_TYPES, initial: 'mobile', input: 'tel' },
  websites: { key: 'url', types: CONTACT_WEBSITE_TYPES, initial: 'homepage', input: 'url' },
  relations: { key: 'name', types: CONTACT_RELATION_TYPES, initial: 'friend', input: 'text' },
  dates: { key: 'date', types: CONTACT_DATE_TYPES, initial: 'anniversary', input: 'date' },
} as const;

/** A value of any list, as edited here. */
interface Value {
  text: string;
  type: string;
  label: string | null;
}

function valuesOf(contact: ContactEntity, name: ContactValueListName): Value[] {
  const { key } = LISTS[name];
  return (contact.data[name] as readonly Record<string, unknown>[]).map((item) => ({
    text: String(item[key] ?? ''),
    type: String(item.type),
    label: (item.label as string | null) ?? null,
  }));
}

function inputOf(name: ContactValueListName, values: readonly Value[]): ContactInput {
  const { key } = LISTS[name];
  return {
    [name]: values.map(({ text, type, label }) => ({ [key]: text, type, label })),
  } as unknown as ContactInput;
}

export interface ContactValueListProps {
  getContact: () => ContactEntity;
  name: ContactValueListName;
  /** Before the first value. */
  icon: React.ReactNode;
  canWrite: boolean;
}

/**
 * Several values of one kind (emails, phones...), each with its type: edited in place, a type
 * menu and a remove button beside each; an add button below.
 */
export function ContactValueList({ getContact, name, icon, canWrite }: ContactValueListProps) {
  const t = useMessages().contacts;
  const save = useSaveContact(getContact);
  const [adding, setAdding] = useState(false);
  const [errors, setErrors] = useState<Record<number, string>>({});
  const list = LISTS[name];
  const names = t.types[name] as Record<string, string>;
  const values = valuesOf(getContact(), name);
  const typeName = ({ type, label }: Pick<Value, 'type' | 'label'>) =>
    type === 'custom' && label ? label : (names[type] ?? type);

  /** Saves the list `change` gives, the error under the value `index` if it fails. */
  async function saveValues(index: number, change: (values: Value[]) => Value[]) {
    try {
      await save(name, (input) => ({
        ...input,
        ...inputOf(name, change(valuesOf(getContact(), name))),
      }));
      setErrors(({ [index]: _done, ...others }) => others);
    } catch (cause) {
      setErrors((others) => ({ ...others, [index]: (cause as Error).message }));
      throw cause;
    }
  }

  const replace = (index: number, value: Partial<Value>) =>
    saveValues(index, (current) =>
      current.map((item, at) => (at === index ? { ...item, ...value } : item)),
    );
  const remove = (index: number) =>
    saveValues(index, (current) => current.filter((_, at) => at !== index));

  if (!canWrite && values.length === 0) return null;

  return (
    <Stack gap="sm">
      {values.map((value, index) => (
        <div key={index} className="flex min-w-0 items-start gap-1">
          <Field
            className="flex-1"
            icon={index === 0 ? icon : null}
            label={typeName(value)}
            value={value.text}
            placeholder={t.fields[name].placeholder}
            type={list.input}
            readOnly={!canWrite}
            error={errors[index]}
            // Emptied, the value goes.
            onCommit={(text) => (text ? replace(index, { text }) : remove(index))}
            onCancel={() => setErrors(({ [index]: _cancelled, ...others }) => others)}
          />
          {canWrite && (
            <div className="mt-5 flex">
              <ContactTypeMenu
                types={list.types}
                names={names}
                value={value.type}
                label={value.label}
                onChange={(type, label) => replace(index, { type, label })}
              />
              <Button
                variant="ghost"
                size="icon-sm"
                title={t.types.remove}
                aria-label={`${t.types.remove} ${value.text}`}
                onClick={() => void remove(index).catch(() => undefined)}
              >
                <XIcon />
              </Button>
            </div>
          )}
        </div>
      ))}
      {adding && (
        <NewValue
          icon={values.length === 0 ? icon : null}
          label={typeName({ type: list.initial, label: null })}
          placeholder={t.fields[name].placeholder}
          type={list.input}
          error={errors[values.length]}
          onCommit={(text) =>
            saveValues(values.length, (current) => [
              ...current,
              { text, type: list.initial, label: null },
            ])
          }
          onDone={() => {
            setAdding(false);
            setErrors(({ [values.length]: _new, ...others }) => others);
          }}
        />
      )}
      {canWrite && !adding && values.length < CONTACT_LIST_MAX && (
        <div className="flex items-center gap-3">
          {/* Lines the button up with the values, under their icon. */}
          <span aria-hidden className="size-4 shrink-0" />
          <Button variant="ghost" size="sm" onClick={() => setAdding(true)}>
            <PlusIcon />
            {t.fields[name].add}
          </Button>
        </div>
      )}
    </Stack>
  );
}

interface NewValueProps {
  icon: React.ReactNode;
  label: string;
  placeholder: string;
  type: 'email' | 'tel' | 'url' | 'text' | 'date';
  error: string | undefined;
  onCommit: (text: string) => Promise<void>;
  /** Saved, or abandoned. */
  onDone: () => void;
}

/** An in-place field of the kind the list holds: a date has its own, whose year may be left out. */
function Field({
  type,
  ...props
}: {
  type: 'email' | 'tel' | 'url' | 'text' | 'date';
} & InlineDateFieldProps) {
  if (type === 'date') return <InlineDateField {...props} />;
  return <InlineField type={type} autoComplete="off" {...props} />;
}

/** A value being added: a field open from the start, gone once saved or abandoned. */
function NewValue({ icon, label, placeholder, type, error, onCommit, onDone }: NewValueProps) {
  const row = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Focusing the field from the keyboard's side opens it.
    row.current?.querySelector('button')?.focus();
  }, []);

  return (
    <div ref={row}>
      <Field
        icon={icon}
        label={label}
        value=""
        placeholder={placeholder}
        type={type}
        error={error}
        onCommit={(text) => (text ? onCommit(text) : undefined)}
        onEditingChange={(editing) => {
          if (!editing) onDone();
        }}
      />
    </div>
  );
}
