import type { Label, LabelColor } from '@ismou-workspace/contacts-contracts/api';
import { Button, Dialog, Field, Swatches } from '@ismou-workspace/ui';
import { ApiError } from '@ismou-workspace/web-kit';
import { type FormEvent, useId, useState } from 'react';
import { useMessages } from '../../translations';
import type { ContactEntity } from '../contacts/contact-entity';
import { useFailure } from '../contacts/use-contact-operations';
import { useLabelActions } from './use-labels';

const DEFAULT_COLOUR: LabelColor = 'lilac';

/** A new label, or one renamed: its name and colour. */
export function LabelDialog({
  label,
  contacts,
  onClose,
}: {
  label: Label | undefined;
  /** Put in a new label. */
  contacts: readonly ContactEntity[];
  onClose: () => void;
}) {
  const t = useMessages();
  const { create, change } = useLabelActions();
  const fail = useFailure();
  const [name, setName] = useState(label?.name ?? '');
  const [colour, setColour] = useState<LabelColor>(label?.color ?? DEFAULT_COLOUR);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const form = useId();

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = name.trim();
    if (!value) return setError(t.labels.enter);
    if (value.length > 60) return setError(t.labels.tooLong);
    setBusy(true);
    try {
      const input = { name: value, color: colour };
      if (label) await change(label, input);
      else await create(input, contacts);
      onClose();
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 409) setError(t.labels.used);
      else fail(failure);
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={label ? t.labels.edit : t.labels.new}
      actions={
        <>
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button variant="ink" type="submit" form={form} busy={busy}>
            {label ? t.common.save : t.labels.create}
          </Button>
        </>
      }
    >
      <form id={form} onSubmit={submit} className="grid gap-4">
        <Field
          label={t.labels.name}
          placeholder={t.labels.example}
          value={name}
          error={error}
          autoFocus
          onChange={(event) => {
            setName(event.target.value);
            setError(undefined);
          }}
        />
        <div className="grid gap-2">
          <span className="font-medium">{t.labels.colour}</span>
          <Swatches
            value={colour}
            label={t.labels.colour}
            onChange={(value) => {
              if (value !== 'white') setColour(value);
            }}
          />
        </div>
      </form>
    </Dialog>
  );
}
