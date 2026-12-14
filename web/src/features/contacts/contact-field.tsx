import { InlineDateField, InlineField } from '@ismou-workspace/ui';
import type * as React from 'react';
import { useState } from 'react';
import type { ContactEntity } from './contact-entity';
import { type ContactTextField, contactText } from './contact-form-values';
import { useSaveContact } from './use-save-contact';

export interface ContactFieldProps {
  /** Reads the contact at commit time, so a save never resends a value another field changed. */
  getContact: () => ContactEntity;
  name: ContactTextField;
  label: string;
  /** Before the field; `null` keeps its room empty, to line up with fields that have one. */
  icon: React.ReactNode;
  placeholder: string;
  type?: 'text' | 'date';
  /** Several lines (the note). */
  multiline?: boolean;
  /** Whether the contact can be updated here: otherwise, the value is plain text. */
  canWrite: boolean;
  className?: string;
}

/**
 * One value of the contact. Editing it updates the whole contact at its provider (an update
 * replaces every field); invalid values and errors are shown under the field, which stays open.
 */
export function ContactField({
  getContact,
  name,
  label,
  icon,
  placeholder,
  type,
  multiline,
  canWrite,
  className,
}: ContactFieldProps) {
  const save = useSaveContact(getContact);
  const [error, setError] = useState<string>();

  async function commit(next: string) {
    try {
      await save(name, (input) => ({ ...input, [name]: next }));
      setError(undefined);
    } catch (cause) {
      setError((cause as Error).message);
      throw cause;
    }
  }

  if (type === 'date') {
    return (
      <InlineDateField
        className={className}
        icon={icon}
        label={label}
        value={contactText(getContact().data, name)}
        placeholder={placeholder}
        readOnly={!canWrite}
        error={error}
        onCommit={commit}
        onCancel={() => setError(undefined)}
      />
    );
  }
  return (
    <InlineField
      className={className}
      icon={icon}
      label={label}
      value={contactText(getContact().data, name)}
      placeholder={placeholder}
      type={type}
      multiline={multiline}
      autoComplete="off"
      readOnly={!canWrite}
      error={error}
      onCommit={commit}
      // Escape restores the saved value, so its error no longer applies.
      onCancel={() => setError(undefined)}
    />
  );
}
